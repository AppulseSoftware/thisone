import { DurableObject } from "cloudflare:workers";
import {
  type AgentMessage,
  CLOSE_LOGGED_OUT,
  type Comment,
  type CommentInput,
  type CommentStatus,
  type Machine,
  type Person,
  type Project,
  type Reply,
  type Role,
} from "@appulse/thisone-protocol";
import type { Env } from "./env.js";
import { createToken, hash } from "./tokens.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const INVITE_MS = 7 * DAY_MS;
const SESSION_MS = 90 * DAY_MS;
const LOGIN_CODE_MS = 10 * 60 * 1000;
const MIN_SETUP_CODE_LENGTH = 20;

/** Who a request comes from. */
export type Identity =
  | { kind: "machine"; id: string; name: string }
  | { kind: "session"; personId: string; name: string; role: Role; project: string };

/** The outcome of a request that can be refused. RPC does not carry custom errors. */
export type Result<T> = { ok: true; value: T } | { ok: false; status: 401 | 403 | 404 | 409; error: string };
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const refuse = (status: 401 | 403 | 404 | 409, error: string) => ({ ok: false, status, error }) as const;
const NO_COMMENT = refuse(404, "There is no comment with this id");

type CommentRow = {
  id: string;
  project: string;
  author: string;
  input: string;
  status: CommentStatus;
  claimed_by: string | null;
  claim_session: string | null;
  has_screenshot: number;
  created_at: string;
};

/** Everything of one deployment, and the sockets of the agents that receive its comments. */
export class Store extends DurableObject<Env> {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        origins TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS machines (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS people (
        id TEXT PRIMARY KEY,
        project TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        -- The invite until it is opened, the session after that.
        token_hash TEXT NOT NULL UNIQUE,
        joined INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS login_codes (
        code_hash TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS used_setup_codes (code_hash TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS comments (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        project TEXT NOT NULL,
        page TEXT NOT NULL,
        author_id TEXT NOT NULL,
        author TEXT NOT NULL,
        input TEXT NOT NULL,
        status TEXT NOT NULL,
        claimed_by TEXT,
        claim_session TEXT,
        round INTEGER NOT NULL DEFAULT 0,
        has_screenshot INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS comments_page ON comments (project, page, seq);
      CREATE INDEX IF NOT EXISTS comments_status ON comments (project, status, seq);
      CREATE TABLE IF NOT EXISTS replies (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        comment_id TEXT NOT NULL,
        -- Null for the agent.
        author TEXT,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS replies_comment ON replies (comment_id, seq);
    `);
    // Answers keepalives without waking a hibernated object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  // --- Access ---

  async authenticate(token: string): Promise<Identity | null> {
    const tokenHash = await hash(token);
    const [machine] = this.sql.exec<{ id: string; name: string }>(
      "SELECT id, name FROM machines WHERE token_hash = ?",
      tokenHash,
    );
    if (machine) return { kind: "machine", ...machine };
    const [person] = this.sql.exec<{ id: string; name: string; role: Role; project: string }>(
      "SELECT id, name, role, project FROM people WHERE token_hash = ? AND joined = 1 AND expires_at > ?",
      tokenHash,
      Date.now(),
    );
    if (!person) return null;
    const { id: personId, name, role, project } = person;
    return { kind: "session", personId, name, role, project };
  }

  /** Swaps a setup code or login code for a machine token. Either code works once. */
  async login(code: string, name: string): Promise<Result<{ token: string }>> {
    const codeHash = await hash(code);
    const setupCode = this.env.THISONE_SETUP_CODE;
    const isSetupCode = setupCode !== undefined && codeHash === (await hash(setupCode));
    const token = createToken("machine");
    const tokenHash = await hash(token);

    // Nothing is awaited from here on, so two requests cannot use the same code.
    if (isSetupCode) {
      if (setupCode.length < MIN_SETUP_CODE_LENGTH) {
        return refuse(
          403,
          `THISONE_SETUP_CODE is too easy to guess. Use at least ${MIN_SETUP_CODE_LENGTH} random characters`,
        );
      }
      const { rowsWritten } = this.sql.exec(
        "INSERT INTO used_setup_codes (code_hash) VALUES (?) ON CONFLICT DO NOTHING",
        codeHash,
      );
      if (rowsWritten === 0) {
        return refuse(
          403,
          "This setup code was already used. Run `thisone login-code` on a machine that is logged in, " +
            "or set a new THISONE_SETUP_CODE",
        );
      }
    } else {
      const [valid] = this.sql.exec(
        "DELETE FROM login_codes WHERE code_hash = ? AND expires_at > ? RETURNING code_hash",
        codeHash,
        Date.now(),
      );
      if (!valid) return refuse(401, "This code is wrong or has expired");
    }
    this.sql.exec(
      "INSERT INTO machines (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)",
      crypto.randomUUID(),
      name,
      tokenHash,
      new Date().toISOString(),
    );
    return ok({ token });
  }

  async createLoginCode(): Promise<string> {
    const code = createToken("login");
    const codeHash = await hash(code);
    this.sql.exec("DELETE FROM login_codes WHERE expires_at <= ?", Date.now());
    this.sql.exec("INSERT INTO login_codes VALUES (?, ?)", codeHash, Date.now() + LOGIN_CODE_MS);
    return code;
  }

  listMachines(): Machine[] {
    return this.sql
      .exec<{ id: string; name: string; createdAt: string }>(
        "SELECT id, name, created_at AS createdAt FROM machines ORDER BY created_at",
      )
      .toArray();
  }

  removeMachine(id: string): boolean {
    for (const socket of this.ctx.getWebSockets(machineTag(id))) {
      socket.close(CLOSE_LOGGED_OUT, "This machine was logged out");
    }
    return this.sql.exec("DELETE FROM machines WHERE id = ?", id).rowsWritten > 0;
  }

  // --- Projects and people ---

  /** Creates a project, or replaces the origins of an existing one. */
  saveProject({ id, origins }: Project): void {
    this.sql.exec(
      "INSERT INTO projects (id, origins) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET origins = excluded.origins",
      id,
      JSON.stringify(origins),
    );
  }

  getProject(id: string): Project | null {
    return this.listProjects().find((project) => project.id === id) ?? null;
  }

  listProjects(): Project[] {
    return this.sql
      .exec<{ id: string; origins: string }>("SELECT id, origins FROM projects ORDER BY id")
      .toArray()
      .map(({ id, origins }) => ({ id, origins: JSON.parse(origins) as string[] }));
  }

  async invite(project: string, name: string, role: Role): Promise<Result<{ invite: string }>> {
    const invite = createToken("invite");
    const inviteHash = await hash(invite);
    if (!this.getProject(project)) return refuse(404, `There is no project "${project}"`);
    this.sql.exec(
      "INSERT INTO people (id, project, name, role, token_hash, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
      crypto.randomUUID(),
      project,
      name,
      role,
      inviteHash,
      Date.now() + INVITE_MS,
    );
    return ok({ invite });
  }

  /** Swaps an invite for a session. An invite works once. */
  async accept(invite: string): Promise<Result<{ token: string }>> {
    const token = createToken("session");
    const [inviteHash, tokenHash] = await Promise.all([hash(invite), hash(token)]);
    const { rowsWritten } = this.sql.exec(
      `UPDATE people SET token_hash = ?, joined = 1, expires_at = ?
       WHERE token_hash = ? AND joined = 0 AND expires_at > ?`,
      tokenHash,
      Date.now() + SESSION_MS,
      inviteHash,
      Date.now(),
    );
    if (rowsWritten === 0) {
      return refuse(401, "This invite was already used or has expired. Ask for a new one");
    }
    return ok({ token });
  }

  listPeople(): Person[] {
    return this.sql
      .exec<{ id: string; project: string; name: string; role: Role; joined: number }>(
        "SELECT id, project, name, role, joined FROM people WHERE expires_at > ? ORDER BY project, name",
        Date.now(),
      )
      .toArray()
      .map((person) => ({ ...person, joined: person.joined === 1 }));
  }

  setRole(id: string, role: Role): boolean {
    return this.sql.exec("UPDATE people SET role = ? WHERE id = ?", role, id).rowsWritten > 0;
  }

  removePerson(id: string): boolean {
    return this.sql.exec("DELETE FROM people WHERE id = ?", id).rowsWritten > 0;
  }

  // --- Comments ---

  /** Stores a comment. It reaches the agents at once, unless someone has to approve it first. */
  create(
    input: CommentInput,
    author: Extract<Identity, { kind: "session" }>,
    hasScreenshot: boolean,
  ): Result<Comment> {
    const { rowsWritten } = this.sql.exec(
      `INSERT INTO comments
         (id, project, page, author_id, author, input, status, has_screenshot, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
      input.id,
      author.project,
      pageKey(input.page.url),
      author.personId,
      author.name,
      JSON.stringify(input),
      author.role === "reviewer" ? "pending" : "open",
      hasScreenshot ? 1 : 0,
      new Date().toISOString(),
    );
    // The same id again is a retry, if it comes from the same person.
    const comment = this.find(input.id, author.personId);
    if (!comment) return refuse(409, "This comment id is taken");
    if (rowsWritten > 0) this.push(comment);
    return ok(comment);
  }

  /** A comment by its id, optionally only when `authorId` wrote it. */
  find(id: string, authorId?: string): Comment | null {
    const [row] = this.sql.exec<CommentRow>(
      "SELECT * FROM comments WHERE id = ?1 AND (?2 IS NULL OR author_id = ?2)",
      id,
      authorId ?? null,
    );
    return row ? this.toComment(row) : null;
  }

  /** The newest 200 comments that match, oldest first. */
  list(filter: { project: string; url?: string; status?: CommentStatus }): Comment[] {
    const rows = this.sql.exec<CommentRow>(
      `SELECT * FROM comments
       WHERE project = ?1 AND (?2 IS NULL OR page = ?2) AND (?3 IS NULL OR status = ?3)
       ORDER BY seq DESC LIMIT 200`,
      filter.project,
      filter.url ? pageKey(filter.url) : null,
      filter.status ?? null,
    );
    return [...rows].reverse().map((row) => this.toComment(row));
  }

  /** Lets a pending comment through to the agents, or drops it. `project` limits who may do it. */
  review(id: string, decision: "approve" | "dismiss", project?: string): Result<Comment> {
    const { rowsWritten } = this.sql.exec(
      `UPDATE comments SET status = ?1, round = round + 1
       WHERE id = ?2 AND status = 'pending' AND (?3 IS NULL OR project = ?3)`,
      decision === "approve" ? "open" : "dismissed",
      id,
      project ?? null,
    );
    const comment = this.find(id);
    if (!comment || (project && comment.project !== project)) return NO_COMMENT;
    if (rowsWritten === 0) return refuse(409, "This comment is not waiting for approval");
    this.push(comment);
    return ok(comment);
  }

  /**
   * Gives an open comment to one agent session. The others are told that it is taken. After an
   * answer from the page it is open again, but still belongs to the session that worked on it.
   */
  claim(id: string, machine: string, session: string): Result<Comment> {
    const holder = this.holderOf(id);
    if (holder && holder !== session) {
      return refuse(409, "Another agent session is working on this comment");
    }
    this.sql.exec(
      `UPDATE comments SET status = 'picked_up', claimed_by = ?, claim_session = ?
       WHERE id = ? AND status = 'open'`,
      machine,
      session,
      id,
    );
    const [row] = this.sql.exec<CommentRow>("SELECT * FROM comments WHERE id = ?", id);
    if (!row) return NO_COMMENT;
    if (row.status === "picked_up" && row.claim_session === session) return ok(this.toComment(row));
    if (row.status === "picked_up") {
      return refuse(409, `Another agent session on ${row.claimed_by} is working on this comment`);
    }
    return refuse(409, `This comment is ${row.status}, so it cannot be picked up`);
  }

  /** Makes a comment available again, for example because the session that had it ended. */
  release(id: string): Result<Comment> {
    const { rowsWritten } = this.sql.exec(
      `UPDATE comments SET status = 'open', claimed_by = NULL, claim_session = NULL,
         round = round + 1
       WHERE id = ? AND status IN ('picked_up', 'asked')`,
      id,
    );
    const comment = this.find(id);
    if (!comment) return NO_COMMENT;
    if (rowsWritten === 0) return refuse(409, "Nobody is working on this comment");
    this.push(comment);
    return ok(comment);
  }

  /** `project` limits who may do it. */
  resolve(id: string, project?: string): Result<Comment> {
    this.sql.exec(
      `UPDATE comments SET status = 'resolved'
       WHERE id = ?1 AND status <> 'dismissed' AND (?2 IS NULL OR project = ?2)`,
      id,
      project ?? null,
    );
    const comment = this.find(id);
    if (!comment || (project && comment.project !== project)) return NO_COMMENT;
    if (comment.status !== "resolved") return refuse(409, `This comment is ${comment.status}`);
    return ok(comment);
  }

  /** A reply from the agent, which then waits for an answer. */
  reply(id: string, body: string): Result<Comment> {
    if (!this.find(id)) return NO_COMMENT;
    this.addReply(id, null, body);
    this.sql.exec("UPDATE comments SET status = 'asked' WHERE id = ? AND status = 'picked_up'", id);
    return ok(this.find(id) as Comment);
  }

  /** A reply from the page. It goes to the agent, unless someone has to approve it first. */
  answer(id: string, body: string, author: Extract<Identity, { kind: "session" }>): Result<Comment> {
    const before = this.find(id);
    if (!before || before.project !== author.project) return NO_COMMENT;
    if (before.status === "dismissed") return refuse(409, "This comment was dismissed");
    this.addReply(id, author.name, body);
    if (before.status !== "pending") {
      this.sql.exec(
        "UPDATE comments SET status = ?, claimed_by = NULL, round = round + 1 WHERE id = ?",
        author.role === "reviewer" ? "pending" : "open",
        id,
      );
    }
    const comment = this.find(id) as Comment;
    this.push(comment);
    return ok(comment);
  }

  private addReply(id: string, author: string | null, body: string) {
    this.sql.exec(
      "INSERT INTO replies (id, comment_id, author, body, created_at) VALUES (?, ?, ?, ?, ?)",
      crypto.randomUUID(),
      id,
      author,
      body,
      new Date().toISOString(),
    );
  }

  // --- Agents ---

  /** Connects an agent. It first gets every open comment, so nothing is lost while offline. */
  override fetch(request: Request): Response {
    const { searchParams } = new URL(request.url);
    const project = searchParams.get("project") ?? "";
    const machine = searchParams.get("machine") ?? "";
    const session = searchParams.get("session") ?? "";
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [projectTag(project), machineTag(machine), sessionTag(session)]);
    for (const comment of this.list({ project, status: "open" })) {
      if ((this.holderOf(comment.id) ?? session) === session) server.send(this.message(comment));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  /** The session that worked on a comment, while it is connected. */
  private holderOf(id: string): string | null {
    const [row] = this.sql.exec<{ claim_session: string | null }>(
      "SELECT claim_session FROM comments WHERE id = ?",
      id,
    );
    const session = row?.claim_session;
    return session && this.ctx.getWebSockets(sessionTag(session)).length > 0 ? session : null;
  }

  /**
   * Sends an open comment to the session that worked on it before. Without one, every session gets
   * it, and `claim` decides who works on it.
   */
  private push(comment: Comment) {
    if (comment.status !== "open") return;
    const holder = this.holderOf(comment.id);
    const tag = holder ? sessionTag(holder) : projectTag(comment.project);
    for (const socket of this.ctx.getWebSockets(tag)) {
      try {
        socket.send(this.message(comment));
      } catch {
        // The socket is closing. The comment stays open, so the next connection gets it.
      }
    }
  }

  private message(comment: Comment): string {
    const { round } = this.sql
      .exec<{ round: number }>("SELECT round FROM comments WHERE id = ?", comment.id)
      .one();
    const message: AgentMessage = { type: "comment", comment, round };
    return JSON.stringify(message);
  }

  private toComment(row: CommentRow): Comment {
    const replies = this.sql.exec<Pick<Reply, keyof Reply>>(
      "SELECT id, author, body, created_at AS createdAt FROM replies WHERE comment_id = ? ORDER BY seq",
      row.id,
    );
    return {
      ...(JSON.parse(row.input) as CommentInput),
      project: row.project,
      author: row.author,
      status: row.status,
      claimedBy: row.claimed_by,
      hasScreenshot: row.has_screenshot === 1,
      createdAt: row.created_at,
      replies: replies.toArray(),
    };
  }
}

const projectTag = (id: string) => `project:${id}`;
const machineTag = (id: string) => `machine:${id}`;
const sessionTag = (id: string) => `session:${id}`;

/** Comments belong to a path; the query and hash change too often to match on. */
function pageKey(url: string): string {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
}
