import { createRequire } from "node:module";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import type { Comment } from "@appulse/thisone-protocol";
import { type CommentSource, messageOf } from "./client.js";
import { createPrompt } from "./prompt.js";

const { version } = createRequire(import.meta.url)("../package.json") as { version: string };

const INSTRUCTIONS = `Comments that reviewers leave on a website arrive as <channel source="thisone" comment_id="...">.
For each one: call pick_up with its comment_id. If that says another session has it, leave it alone. Otherwise look at the screenshot, make the change, then call resolve with a short note on what you changed. Use reply to ask the reviewer something or to explain why you are not making a change. The reviewer sees both on the page. When they answer, the comment arrives again with the conversation in it: pick it up again and continue where you were.
If comments do not arrive by themselves, call wait_for_comment.`;

const id = { type: "string", description: "The comment_id" };
const tool = (name: string, description: string, properties: Record<string, unknown> = {}) => ({
  name,
  description,
  inputSchema: { type: "object" as const, properties, required: Object.keys(properties) },
});
const TOOLS = [
  tool("list_comments", "List the comments that are open or being worked on"),
  tool("pick_up", "Take a comment, so no other session works on it, and tell the reviewer", {
    comment_id: id,
  }),
  tool("release", "Give back a comment you picked up but will not finish", { comment_id: id }),
  tool("reply", "Answer the reviewer on the page", {
    comment_id: id,
    text: { type: "string", description: "What to tell the reviewer" },
  }),
  tool("resolve", "Mark a comment as done", {
    comment_id: id,
    text: { type: "string", description: "What you changed" },
  }),
  tool("wait_for_comment", "Return the oldest open comment, waiting up to 50 seconds for one"),
];

const WAIT_MS = 50_000;

/** Runs the MCP server that Claude Code starts. Stdout is the protocol, so logs go to stderr. */
export async function runMcp(
  comments: CommentSource,
  options: { sourceMaps?: string } = {},
): Promise<void> {
  const log = (message: string) => console.error(`[thisone] ${message}`);
  const arrivals = new EventTarget();

  const server = new Server(
    { name: "thisone", version },
    {
      capabilities: { experimental: { "claude/channel": {} }, tools: {} },
      instructions: INSTRUCTIONS,
    },
  );
  const format = (comment: Comment) => createPrompt(comments, comment, options.sourceMaps);

  const nextComment = async (): Promise<string> => {
    const arrived = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, WAIT_MS);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      arrivals.addEventListener("comment", done, { once: true });
    });
    let [comment] = await comments.list("open");
    if (!comment) {
      await arrived;
      [comment] = await comments.list("open");
    }
    return comment ? format(comment) : "No comments yet. Call wait_for_comment again to keep waiting.";
  };

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const { comment_id = "", text = "" } = (params.arguments ?? {}) as Record<string, string>;
    const run = async () => {
      switch (params.name) {
        case "list_comments":
          return listComments(await comments.list());
        case "pick_up":
          await comments.claim(comment_id);
          return "Picked up";
        case "release":
          await comments.release(comment_id);
          return "Released";
        case "reply":
          await comments.reply(comment_id, text);
          return "Sent";
        case "resolve":
          await comments.reply(comment_id, text);
          await comments.resolve(comment_id);
          return "Resolved";
        case "wait_for_comment":
          return nextComment();
        default:
          throw new Error(`Unknown tool: ${params.name}`);
      }
    };
    try {
      return { content: [{ type: "text", text: await run() }] };
    } catch (error) {
      return { content: [{ type: "text", text: messageOf(error) }], isError: true };
    }
  });

  const session = new AbortController();
  server.onclose = () => session.abort();
  // Claude Code ends a server by closing its stdin, which the SDK does not report as a close.
  process.stdin.once("end", () => session.abort());

  // Pushing before the handshake is done would lose the comment without an error.
  const ready = new Promise<void>((resolve) => {
    server.oninitialized = resolve;
  });
  await server.connect(new StdioServerTransport());
  await ready;

  await comments.subscribe(
    async (comment) => {
      const content = await format(comment);
      arrivals.dispatchEvent(new Event("comment"));
      await server.notification({
        method: "notifications/claude/channel",
        params: { content, meta: { comment_id: comment.id } },
      });
      log(`Sent comment ${comment.id}`);
    },
    { signal: session.signal, log },
  );
}

function listComments(comments: Comment[]): string {
  const lines = comments
    .filter(({ status }) => status === "open" || status === "picked_up" || status === "asked")
    .map(({ id, status, author, page, body, claimedBy }) =>
      // JSON keeps text from the reviewer on one line. An agent has to pick it up to act on it.
      JSON.stringify({ id, status, claimedBy, author, url: page.url, comment: body.slice(0, 200) }),
    );
  return lines.join("\n").replaceAll("<", "\\u003c") || "No open comments";
}
