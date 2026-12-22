import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Comment } from "@appulse/thisone-protocol";
import type { CommentSource } from "./client.js";
import { formatComment } from "./format.js";
import { locate } from "./source-maps.js";

/** Collects everything the agent gets for a comment. `sourceMaps` is a directory with a local build. */
export async function createPrompt(
  comments: CommentSource,
  comment: Comment,
  sourceMaps?: string,
): Promise<string> {
  const screenshot = await comments.screenshot(comment);
  const screenshotPath = screenshot && (await saveScreenshot(comment.id, screenshot));
  if (!sourceMaps) return formatComment(comment, { screenshotPath });
  const located = await locate(comment, sourceMaps);
  return formatComment(located.comment, {
    screenshotPath,
    missingMapsIn: located.incomplete ? sourceMaps : undefined,
  });
}

/** Saves the screenshot where only this user can read it, and returns its path. */
async function saveScreenshot(id: string, image: Uint8Array): Promise<string> {
  const directory = join(tmpdir(), "thisone");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  // The server only accepts UUIDs, but its answer must not be able to pick another path here.
  const path = join(directory, `${id.replace(/[^\w-]/g, "")}.png`);
  await writeFile(path, image, { mode: 0o600 });
  return path;
}
