import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { userInfo } from "node:os";
import { serve } from "@hono/node-server";
import { CommentInput, framePage, MAX_SCREENSHOT_BYTES, ReplyInput } from "@appulse/thisone-protocol";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Agent } from "./agents.js";
import { type Entry, Store } from "./store.js";
import { createThreads } from "./threads.js";

const WIDGET = new URL("../widget/", import.meta.url);

export interface LocalServerOptions {
  agent: Agent;
  /** Directory the agent works in. */
  cwd: string;
  /** Where the comments are kept. */
  directory: string;
  /** Sites that may show the widget, as in a content security policy. */
  ancestors: string[];
  /** Absolute paths of the files the page has loaded. */
  getFiles: () => string[];
  log: (message: string) => void;
}

/**
 * A Thisone server for one person on one machine. Whoever can post here gives orders to an agent, so
 * it only listens on this machine and every request needs a token. The token is in the page inside
 * the iframe, which other sites can neither read nor show.
 */
export async function startLocalServer(options: LocalServerOptions): Promise<{ url: string }> {
  const { agent, cwd, directory, ancestors, getFiles, log } = options;
  const token = randomBytes(32).toString("base64url");
  const author = userInfo().username;
  const store = new Store(directory);
  const threads = createThreads({ agent, store, cwd, getFiles, log });
  let host = "";

  const toComment = ({ comment, threadId }: Entry) => ({
    ...comment,
    thread: {
      agent: agent.name,
      command:
        threadId && agent.resumeCommand ? `cd ${quote(cwd)} && ${agent.resumeCommand(threadId)}` : null,
    },
  });
  const work = () => {
    threads.start().catch((error: unknown) => log(String(error)));
  };

  const app = new Hono();

  // A site can point its own domain at this machine, but the browser then sends that domain here.
  app.use(async (c, next) => {
    if (c.req.header("Host") !== host) return c.text("Wrong host", 403);
    await next();
  });

  for (const name of ["thisone.js", "widget.js", "frame.js"]) {
    app.get(`/${name}`, async (c) =>
      c.body(await readFile(new URL(name, WIDGET), "utf8"), 200, {
        "Content-Type": "text/javascript; charset=utf-8",
        // The page imports widget.js from its own origin.
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-cache",
      }),
    );
  }

  app.get("/frame", (c) => {
    const { html, headers } = framePage({ ancestors, session: token });
    return c.html(html, 200, headers);
  });

  app.use("/v1/*", async (c, next) => {
    if (c.req.header("Authorization") !== `Bearer ${token}`) return c.json({ error: "Reload the page" }, 401);
    await next();
  });
  app.get("/v1/me", (c) => c.json({ name: author, role: "trusted" }));

  app.get("/v1/comments", (c) => {
    const path = pathOf(c.req.query("url") ?? "");
    const entries = store.all().filter(({ comment }) => pathOf(comment.page.url) === path);
    return c.json({ comments: entries.map(toComment) });
  });

  app.post("/v1/comments", bodyLimit({ maxSize: MAX_SCREENSHOT_BYTES + 512 * 1024 }), async (c) => {
    const form = await c.req.formData();
    const input = CommentInput.safeParse(parseJson(form.get("comment")));
    if (!input.success) return c.json({ error: input.error.message }, 400);
    const screenshot = form.get("screenshot");
    const image = screenshot instanceof File ? new Uint8Array(await screenshot.arrayBuffer()) : null;
    const entry = store.add(input.data, author, image);
    work();
    return c.json(toComment(entry), 201);
  });

  const find = (c: Context) => store.get(c.req.param("id") ?? "");
  const notFound = (c: Context) => c.json({ error: "There is no comment with this id" }, 404);

  app.post("/v1/comments/:id/replies", async (c) => {
    const entry = find(c);
    if (!entry) return notFound(c);
    const input = ReplyInput.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: input.error.message }, 400);
    store.reply(entry, author, input.data.body);
    // A run that is going on picks it up when it is done.
    if (entry.comment.status !== "picked_up") entry.comment.status = "open";
    store.save(entry);
    work();
    return c.json(toComment(entry), 201);
  });

  app.post("/v1/comments/:id/resolve", (c) => {
    const entry = find(c);
    if (!entry) return notFound(c);
    entry.comment.status = "resolved";
    store.save(entry);
    return c.json(toComment(entry));
  });

  const { port } = await new Promise<AddressInfo>((resolve, reject) => {
    const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 }, resolve);
    server.on("error", reject);
    // Vite decides when the process ends.
    server.unref();
  });
  host = `127.0.0.1:${port}`;
  return { url: `http://${host}` };
}

/** Without the origin, because a dev server does not always get the same port. */
function pathOf(url: string): string | null {
  return URL.canParse(url) ? new URL(url).pathname : null;
}

function parseJson(value: unknown): unknown {
  try {
    return typeof value === "string" ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function quote(path: string): string {
  return /^[\w./-]+$/.test(path) ? path : `'${path.replaceAll("'", "'\\''")}'`;
}
