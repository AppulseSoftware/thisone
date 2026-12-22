import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { CommentSource } from "./client.js";
import { createPrompt } from "./prompt.js";

const run = promisify(execFile);

/** Queues every comment in an existing Codex session. */
export async function runCodex(
  comments: CommentSource,
  options: { thread: string; sourceMaps?: string; signal?: AbortSignal; codexBin?: string },
): Promise<void> {
  const { thread, sourceMaps, signal, codexBin = "codex" } = options;
  const log = (message: string) => console.error(`[thisone] ${message}`);

  await comments.subscribe(
    async (comment) => {
      await comments.claim(comment.id);
      try {
        const message = [
          await createPrompt(comments, comment, sourceMaps),
          "",
          `When it is done, run: thisone resolve ${comment.id} "what you changed"`,
          `To ask the reviewer something, run: thisone reply ${comment.id} "your question"`,
        ].join("\n");
        // Codex keeps its queue on disk, so from here on the comment is safely handed over.
        await run(codexBin, ["queue", `--thread=${thread}`, `--message=${message}`]);
      } catch (error) {
        await comments.release(comment.id);
        throw error;
      }
      log(`Queued comment ${comment.id}`);
    },
    { signal, log },
  );
}
