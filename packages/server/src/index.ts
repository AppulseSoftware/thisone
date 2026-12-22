import {
  AcceptInput,
  CommentInput,
  CommentStatus,
  framePage,
  InviteInput,
  LoginInput,
  MAX_SCREENSHOT_BYTES,
  ProjectInput,
  ReplyInput,
  Role,
  SESSION_HEADER,
} from "@appulse/thisone-protocol";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import type { Env } from "./env.js";
import type { Identity, Result } from "./store.js";

export { Store } from "./store.js";

type App = { Bindings: Env; Variables: { identity: Identity } };
type MachineApp = { Bindings: Env; Variables: { identity: Extract<Identity, { kind: "machine" }> } };
type SessionApp = { Bindings: Env; Variables: { identity: Extract<Identity, { kind: "session" }> } };

const store = (env: Env) => env.STORE.get(env.STORE.idFromName("default"));

const app = new Hono<App>();

app.get("/health", (c) => c.json({ status: "ok" }));

app.get("/frame", async (c) => {
  const project = await store(c.env).getProject(c.req.query("project") ?? "");
  if (!project) return c.text("There is no such project", 404);
  const { html, headers } = framePage({ ancestors: project.origins });
  return c.html(html, 200, headers);
});

// --- Without a token ---

app.post("/v1/login", async (c) => {
  const { code, machine } = await parse(c, LoginInput);
  return respond(c, await store(c.env).login(code, machine));
});

app.post("/v1/accept", async (c) => {
  const { invite } = await parse(c, AcceptInput);
  return respond(c, await store(c.env).accept(invite));
});

// --- With a token. There are no CORS headers: the widget calls this from its own origin. ---

app.use("/v1/*", async (c, next) => {
  const token = c.req.header("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  const identity = token ? await store(c.env).authenticate(token) : null;
  if (!identity) return c.json({ error: "Missing or unknown token" }, 401);
  c.set("identity", identity);
  await next();
});

const sessionOnly = createMiddleware<SessionApp>(async (c, next) => {
  if (c.get("identity").kind !== "session") return c.json({ error: "This is for reviewers" }, 403);
  await next();
});
const machineOnly = createMiddleware<MachineApp>(async (c, next) => {
  if (c.get("identity").kind !== "machine") {
    return c.json({ error: "This needs a machine that is logged in" }, 403);
  }
  await next();
});

app.get("/v1/me", sessionOnly, (c) => {
  const { name, role } = c.get("identity");
  return c.json({ name, role });
});

app.post(
  "/v1/comments",
  sessionOnly,
  bodyLimit({ maxSize: MAX_SCREENSHOT_BYTES + 512 * 1024 }),
  async (c) => {
    const author = c.get("identity");
    const form = await c.req.formData();
    const input = check(CommentInput, parseJson(form.get("comment")));

    const project = await store(c.env).getProject(author.project);
    if (!project?.origins.includes(new URL(input.page.url).origin)) {
      return c.json({ error: "This page is not part of the project" }, 403);
    }

    // Workers types say string, but an uploaded file arrives as a File.
    const screenshot = form.get("screenshot") as unknown;
    const image = screenshot instanceof File ? await screenshot.arrayBuffer() : null;
    if (image && (image.byteLength > MAX_SCREENSHOT_BYTES || !isPng(image))) {
      return c.json({ error: "The screenshot must be a PNG of at most 8 MB" }, 400);
    }

    // A retry, or someone else's id, must not replace the image of a comment that already exists.
    if (image && !(await store(c.env).find(input.id))) {
      await c.env.SCREENSHOTS.put(input.id, image, { httpMetadata: { contentType: "image/png" } });
    }
    return respond(c, await store(c.env).create(input, author, image !== null), 201);
  },
);

app.get("/v1/comments", async (c) => {
  const identity = c.get("identity");
  const query = check(
    z.object({
      project: ProjectInput.shape.id.optional(),
      url: z.url().optional(),
      status: CommentStatus.optional(),
    }),
    c.req.query(),
  );
  const project = identity.kind === "session" ? identity.project : query.project;
  if (!project) return c.json({ error: "Which project?" }, 400);
  return c.json({ comments: await store(c.env).list({ ...query, project }) });
});

for (const decision of ["approve", "dismiss"] as const) {
  app.post(`/v1/comments/:id/${decision}`, async (c) => {
    const identity = c.get("identity");
    if (identity.kind === "session" && identity.role !== "owner") {
      return c.json({ error: "Only the owner can approve comments" }, 403);
    }
    const project = identity.kind === "session" ? identity.project : undefined;
    return respond(c, await store(c.env).review(c.req.param("id"), decision, project));
  });
}

app.get("/v1/comments/:id", machineOnly, async (c) => {
  const comment = await store(c.env).find(c.req.param("id"));
  return comment ? c.json(comment) : c.json({ error: "There is no comment with this id" }, 404);
});

app.get("/v1/comments/:id/screenshot", machineOnly, async (c) => {
  const image = await c.env.SCREENSHOTS.get(c.req.param("id"));
  if (!image) return c.json({ error: "This comment has no screenshot" }, 404);
  return c.body(image.body, 200, {
    "Content-Type": "image/png",
    "X-Content-Type-Options": "nosniff",
  });
});

app.post("/v1/comments/:id/claim", machineOnly, async (c) => {
  const session = c.req.header(SESSION_HEADER);
  if (!session) return c.json({ error: `Missing ${SESSION_HEADER}` }, 400);
  return respond(c, await store(c.env).claim(c.req.param("id"), c.get("identity").name, session));
});
app.post("/v1/comments/:id/release", machineOnly, async (c) =>
  respond(c, await store(c.env).release(c.req.param("id"))),
);
/** Everyone in a project may do this, because an answer opens the comment again. */
app.post("/v1/comments/:id/resolve", async (c) => {
  const identity = c.get("identity");
  const project = identity.kind === "session" ? identity.project : undefined;
  return respond(c, await store(c.env).resolve(c.req.param("id"), project));
});
app.post("/v1/comments/:id/replies", async (c) => {
  const identity = c.get("identity");
  const { body } = await parse(c, ReplyInput);
  const id = c.req.param("id");
  const result =
    identity.kind === "session"
      ? await store(c.env).answer(id, body, identity)
      : await store(c.env).reply(id, body);
  return respond(c, result, 201);
});

app.get("/v1/agent", machineOnly, async (c) => {
  if (c.req.header("Upgrade") !== "websocket") return c.json({ error: "Expected a WebSocket" }, 426);
  const project = c.req.query("project") ?? "";
  if (!(await store(c.env).getProject(project))) {
    return c.json({ error: `There is no project "${project}"` }, 404);
  }
  const session = c.req.header(SESSION_HEADER) ?? "";
  const url = new URL(c.req.url);
  url.search = new URLSearchParams({ project, session, machine: c.get("identity").id }).toString();
  return store(c.env).fetch(new Request(url, c.req.raw));
});

// --- Managing the deployment ---

app.get("/v1/projects", machineOnly, async (c) =>
  c.json({ projects: await store(c.env).listProjects() }),
);
app.post("/v1/projects", machineOnly, async (c) => {
  const project = await parse(c, ProjectInput);
  await store(c.env).saveProject(project);
  return c.json(project);
});
app.post("/v1/invites", machineOnly, async (c) => {
  const { project, name, role } = await parse(c, InviteInput);
  return respond(c, await store(c.env).invite(project, name, role), 201);
});
app.get("/v1/people", machineOnly, async (c) => c.json({ people: await store(c.env).listPeople() }));
app.post("/v1/people/:id/role", machineOnly, async (c) => {
  const { role } = await parse(c, z.object({ role: Role }));
  return doneOr404(c, await store(c.env).setRole(c.req.param("id"), role), "person");
});
app.delete("/v1/people/:id", machineOnly, async (c) =>
  doneOr404(c, await store(c.env).removePerson(c.req.param("id")), "person"),
);
app.post("/v1/login-codes", machineOnly, async (c) =>
  c.json({ code: await store(c.env).createLoginCode() }, 201),
);
app.get("/v1/machines", machineOnly, async (c) =>
  c.json({ machines: await store(c.env).listMachines() }),
);
app.delete("/v1/machines/:id", machineOnly, async (c) =>
  doneOr404(c, await store(c.env).removeMachine(c.req.param("id")), "machine"),
);

class InvalidInput extends Error {}

app.onError((error, c) => {
  if (error instanceof InvalidInput) return c.json({ error: error.message }, 400);
  if ("getResponse" in error) return error.getResponse();
  console.error(error);
  return c.json({ error: "Something went wrong on the Thisone server" }, 500);
});

export default app;

function check<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new InvalidInput(z.prettifyError(result.error));
  return result.data;
}

async function parse<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  return check(schema, await c.req.json().catch(() => null));
}

function respond(c: Context, result: Result<object>, status: 200 | 201 = 200) {
  return result.ok ? c.json(result.value, status) : c.json({ error: result.error }, result.status);
}

function doneOr404(c: Context, found: boolean, what: string) {
  return found ? c.body(null, 204) : c.json({ error: `There is no ${what} with this id` }, 404);
}

function isPng(bytes: ArrayBuffer): boolean {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const start = new Uint8Array(bytes.slice(0, signature.length));
  return signature.every((byte, index) => start[index] === byte);
}

function parseJson(value: unknown): unknown {
  try {
    return typeof value === "string" ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}
