import { randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Comment, CommentInput } from "@appulse/thisone-protocol";

export interface Entry {
  comment: Comment;
  /** The agent's thread about this comment. */
  threadId: string | null;
  /** How many of the replies the agent has seen. */
  seen: number;
}

/** Keeps comments as files, so they are still there after a restart. */
export class Store {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly directory: string) {
    mkdirSync(directory, { recursive: true });
    const files = readdirSync(directory).filter((name) => name.endsWith(".json"));
    const entries = files.map((name) => JSON.parse(readFileSync(join(directory, name), "utf8")) as Entry);
    entries.sort((a, b) => a.comment.createdAt.localeCompare(b.comment.createdAt));
    for (const entry of entries) this.entries.set(entry.comment.id, entry);
  }

  /** Oldest first. */
  all = () => [...this.entries.values()];
  get = (id: string) => this.entries.get(id);

  add(input: CommentInput, author: string, screenshot: Uint8Array | null): Entry {
    const existing = this.entries.get(input.id);
    // The same id again is a retry.
    if (existing) return existing;
    const comment: Comment = {
      ...input,
      project: "local",
      author,
      status: "open",
      claimedBy: null,
      hasScreenshot: screenshot !== null,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    if (screenshot) writeFileSync(this.screenshotPath(input.id), screenshot);
    const entry: Entry = { comment, threadId: null, seen: 0 };
    this.entries.set(input.id, entry);
    this.save(entry);
    return entry;
  }

  /** `author` is null for the agent. */
  reply(entry: Entry, author: string | null, body: string) {
    entry.comment.replies.push({ id: randomUUID(), author, body, createdAt: new Date().toISOString() });
    this.save(entry);
  }

  /** The ids are UUIDs, so they cannot point to another directory. */
  screenshotPath = (id: string) => join(this.directory, `${id}.png`);

  save(entry: Entry) {
    writeFileSync(join(this.directory, `${entry.comment.id}.json`), JSON.stringify(entry));
  }
}
