import { randomUUID } from "node:crypto";
import {
  type AgentMessage,
  CLOSE_LOGGED_OUT,
  type Comment,
  type CommentStatus,
  type Machine,
  type Person,
  type Project,
  type Role,
  SESSION_HEADER,
} from "@appulse/thisone-protocol";

const KEEPALIVE_MS = 30_000;
const MAX_RETRY_MS = 30_000;

/** Where the agent's side gets its comments. Implement this to use your own backend. */
export interface CommentSource {
  list(status?: CommentStatus): Promise<Comment[]>;
  get(id: string): Promise<Comment>;
  /** The PNG, or null when the comment has none. */
  screenshot(comment: Comment): Promise<Uint8Array | null>;
  /** Fails when another agent session already has the comment. */
  claim(id: string): Promise<void>;
  /** Makes a claimed comment available to other sessions again. */
  release(id: string): Promise<void>;
  reply(id: string, body: string): Promise<void>;
  resolve(id: string): Promise<void>;
  /**
   * Calls `onComment` for every open comment and every new one, one at a time, and reconnects when
   * the connection drops. Returns when `signal` aborts.
   */
  subscribe(
    onComment: (comment: Comment) => Promise<void>,
    options?: { signal?: AbortSignal; log?: (message: string) => void },
  ): Promise<void>;
}

export interface ClientOptions {
  url: string;
  token: string;
  project: string;
}

/** Talks to a Thisone server, or any backend with the same HTTP API. */
export class ThisoneClient implements CommentSource {
  /** One process is one agent session. */
  private readonly session = randomUUID();
  /** Offering these to the session that gave them back would go round in circles. */
  private readonly released = new Set<string>();

  constructor(private readonly options: ClientOptions) {}

  async list(status?: CommentStatus): Promise<Comment[]> {
    const query = new URLSearchParams({ project: this.options.project, ...(status && { status }) });
    return (await this.fetchJson<{ comments: Comment[] }>(`/v1/comments?${query}`)).comments;
  }

  get(id: string): Promise<Comment> {
    return this.fetchJson(commentPath(id));
  }

  async screenshot(comment: Comment): Promise<Uint8Array | null> {
    if (!comment.hasScreenshot) return null;
    const response = await this.request(commentPath(comment.id, "screenshot"));
    return new Uint8Array(await response.arrayBuffer());
  }

  async claim(id: string): Promise<void> {
    await this.request(commentPath(id, "claim"), { method: "POST" });
  }

  async release(id: string): Promise<void> {
    this.released.add(id);
    await this.request(commentPath(id, "release"), { method: "POST" });
  }

  async resolve(id: string): Promise<void> {
    await this.request(commentPath(id, "resolve"), { method: "POST" });
  }

  async reply(id: string, body: string): Promise<void> {
    await this.post(commentPath(id, "replies"), { body });
  }

  async review(id: string, decision: "approve" | "dismiss"): Promise<void> {
    await this.request(commentPath(id, decision), { method: "POST" });
  }

  async subscribe(
    onComment: (comment: Comment) => Promise<void>,
    options: { signal?: AbortSignal; log?: (message: string) => void } = {},
  ): Promise<void> {
    const { signal, log = () => {} } = options;
    const delivered = new Set<string>();
    let queue = Promise.resolve();
    let retryMs = 1000;

    const receive = ({ comment, round }: AgentMessage) => {
      const key = `${comment.id}:${round}`;
      if (delivered.has(key) || this.released.has(comment.id)) return;
      delivered.add(key);
      queue = queue
        .then(() => onComment(comment))
        .catch((error: unknown) => {
          // It is still open on the server, so the next connection sends it again.
          delivered.delete(key);
          log(`Could not deliver comment ${comment.id}: ${messageOf(error)}`);
        });
    };

    while (!signal?.aborted) {
      const code = await this.connect(receive, {
        signal,
        onOpen: () => {
          retryMs = 1000;
          log("Connected, waiting for comments");
        },
      });
      if (code === CLOSE_LOGGED_OUT) throw new Error("This machine was logged out");
      if (signal?.aborted) break;
      log(`Disconnected, retrying in ${retryMs / 1000}s`);
      await sleep(retryMs, signal);
      retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
    }
    await queue;
  }

  /** Opens one WebSocket and resolves to its close code. */
  private connect(
    onMessage: (message: AgentMessage) => void,
    options: { signal: AbortSignal | undefined; onOpen: () => void },
  ): Promise<number> {
    const url = new URL("/v1/agent", this.options.url);
    url.searchParams.set("project", this.options.project);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

    return new Promise((resolve) => {
      // Node's WebSocket takes headers, which the DOM type does not know about.
      const socket = new WebSocket(url, {
        headers: { Authorization: `Bearer ${this.options.token}`, [SESSION_HEADER]: this.session },
      } as unknown as string[]);
      let alive = true;
      const keepalive = setInterval(() => {
        if (!alive) return finish(1006);
        alive = false;
        if (socket.readyState === WebSocket.OPEN) socket.send("ping");
      }, KEEPALIVE_MS);
      const abort = () => finish(1000);
      const finish = (code: number) => {
        clearInterval(keepalive);
        options.signal?.removeEventListener("abort", abort);
        socket.close();
        resolve(code);
      };

      options.signal?.addEventListener("abort", abort);
      socket.addEventListener("open", options.onOpen);
      socket.addEventListener("close", (event) => finish(event.code));
      socket.addEventListener("error", () => finish(1006));
      socket.addEventListener("message", (event) => {
        alive = true;
        if (event.data === "pong") return;
        const message = JSON.parse(String(event.data)) as AgentMessage;
        if (message.type === "comment") onMessage(message);
      });
    });
  }

  private async fetchJson<T>(path: string): Promise<T> {
    return (await this.request(path)).json() as Promise<T>;
  }

  private post(path: string, body: unknown) {
    return this.request(path, { method: "POST", body: JSON.stringify(body) });
  }

  private request(path: string, init: RequestInit = {}): Promise<Response> {
    const { url, token } = this.options;
    return request(url, path, { ...init, token, headers: { [SESSION_HEADER]: this.session } });
  }
}

/** Manages a deployment: its projects, people and machines. */
export class AdminClient {
  constructor(private readonly options: { url: string; token: string }) {}

  projects = () => this.call<{ projects: Project[] }>("GET", "/v1/projects").then((r) => r.projects);
  saveProject = (project: Project) => this.call<Project>("POST", "/v1/projects", project);
  invite = (input: { project: string; name: string; role: Role }) =>
    this.call<{ invite: string }>("POST", "/v1/invites", input).then((r) => r.invite);
  people = () => this.call<{ people: Person[] }>("GET", "/v1/people").then((r) => r.people);
  setRole = (id: string, role: Role) => this.call<void>("POST", `/v1/people/${encodeURIComponent(id)}/role`, { role });
  removePerson = (id: string) => this.call<void>("DELETE", `/v1/people/${encodeURIComponent(id)}`);
  loginCode = () => this.call<{ code: string }>("POST", "/v1/login-codes").then((r) => r.code);
  machines = () => this.call<{ machines: Machine[] }>("GET", "/v1/machines").then((r) => r.machines);
  removeMachine = (id: string) => this.call<void>("DELETE", `/v1/machines/${encodeURIComponent(id)}`);

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const { url, token } = this.options;
    const response = await request(url, path, { method, token, body: body && JSON.stringify(body) });
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
}

/** Swaps a setup code or login code for a machine token. */
export async function login(url: string, code: string, machine: string): Promise<string> {
  const body = JSON.stringify({ code, machine });
  const response = await request(url, "/v1/login", { method: "POST", body });
  return ((await response.json()) as { token: string }).token;
}

async function request(
  url: string,
  path: string,
  init: Omit<RequestInit, "headers" | "body"> & {
    token?: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<Response> {
  const { token, headers, body, ...rest } = init;
  const response = await fetch(new URL(path, url), {
    ...rest,
    body: body as string | undefined,
    headers: {
      ...headers,
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
  });
  if (response.ok) return response;
  const { error } = (await response.json().catch(() => ({}))) as { error?: string };
  throw new Error(error ?? `The Thisone server answered ${response.status}`);
}

function commentPath(id: string, action?: string): string {
  return `/v1/comments/${encodeURIComponent(id)}${action ? `/${action}` : ""}`;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done);
  });
}
