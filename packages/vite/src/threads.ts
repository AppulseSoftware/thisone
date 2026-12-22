import { formatComment } from "@appulse/thisone-cli";
import type { Agent } from "./agents.js";
import { completePaths } from "./paths.js";
import type { Entry, Store } from "./store.js";

const INSTRUCTIONS = `Do what the comment asks, in the project you are in. The page is open in a dev server that shows your changes by itself, so do not start another one. Leave your changes uncommitted, unless the comment asks for more.
Your last message is shown to the person next to their comment. Keep it to a few sentences of plain text, without Markdown. If you need an answer before you can finish, begin that message with "Question:".`;

export interface ThreadOptions {
  agent: Agent;
  store: Store;
  cwd: string;
  /** Absolute paths of the files the page has loaded. */
  getFiles: () => string[];
  log: (message: string) => void;
}

/** Gives every comment its own agent thread. Replies from the page continue that thread. */
export function createThreads({ agent, store, cwd, getFiles, log }: ThreadOptions) {
  let isWorking = false;

  // What was going on when the dev server stopped. Starting agents again without anyone asking for it
  // would be a surprise.
  for (const entry of store.all()) {
    if (entry.comment.status !== "open" && entry.comment.status !== "picked_up") continue;
    entry.comment.status = "asked";
    store.reply(entry, null, "The dev server stopped before this was done. Reply to continue.");
  }

  const run = async (entry: Entry) => {
    const { comment } = entry;
    const isNew = entry.threadId === null;
    const unseen = comment.replies.slice(entry.seen).filter((reply) => reply.author !== null);
    const prompt = isNew
      ? `${formatComment(completePaths(comment, getFiles(), cwd), {
          screenshotPath: comment.hasScreenshot ? store.screenshotPath(comment.id) : null,
        })}\n\n${INSTRUCTIONS}`
      : unseen.map((reply) => reply.body).join("\n\n");
    entry.seen = comment.replies.length;
    comment.status = "picked_up";
    store.save(entry);
    log(`${agent.name} is working on "${titleOf(comment.body)}"`);

    let answer: string;
    let isDone = false;
    try {
      const message = await agent.run({
        prompt,
        threadId: entry.threadId,
        title: titleOf(comment.body),
        cwd,
        onThread: (id) => {
          entry.threadId = id;
          store.save(entry);
        },
      });
      const question = message.match(/^\s*question:\s*(.+)/is)?.[1];
      isDone = !question;
      answer = question ?? (message.trim() || "Done");
    } catch (error) {
      // A thread that never got going has nothing to continue.
      if (isNew) entry.threadId = null;
      answer = `${agent.name} stopped: ${error instanceof Error ? error.message : String(error)}`;
      log(answer);
    }
    // Someone may have replied, or marked it as done, in the meantime.
    const hasNewReplies = comment.replies.length > entry.seen;
    if ((comment.status as string) !== "resolved") {
      comment.status = hasNewReplies ? "open" : isDone ? "resolved" : "asked";
    }
    store.reply(entry, null, answer);
  };

  return {
    /** One at a time, because all of them work on the same files. */
    async start() {
      if (isWorking) return;
      isWorking = true;
      const next = () => store.all().find(({ comment }) => comment.status === "open");
      for (let entry = next(); entry; entry = next()) await run(entry);
      isWorking = false;
    },
  };
}

function titleOf(body: string): string {
  const line = body.replace(/\s+/g, " ").trim();
  return line.length > 60 ? `${line.slice(0, 59)}…` : line;
}
