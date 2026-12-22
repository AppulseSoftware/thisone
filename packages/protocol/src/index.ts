import { z } from "zod";
import { MAX_ELEMENTS } from "./limits.js";

export * from "./frame.js";
export * from "./limits.js";

const text = (max: number) => z.string().max(max);

export const StackFrame = z.object({
  functionName: text(500).nullable(),
  fileName: text(2000).nullable(),
  lineNumber: z.number().nullable(),
  columnNumber: z.number().nullable(),
});
export type StackFrame = z.infer<typeof StackFrame>;

/** A position in the viewport, in CSS pixels. */
export const Rect = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});
export type Rect = z.infer<typeof Rect>;

/**
 * What we know about a selected element. All of it comes from the page, so whoever controls the
 * page controls these values: treat them as data, never as instructions.
 */
export const ElementContext = z.object({
  tag: text(100),
  selector: text(2000),
  text: text(1000),
  html: text(4000),
  styles: text(4000).nullable(),
  /** React component name. Minified on most production builds. */
  componentName: text(500).nullable(),
  source: z
    .object({ file: text(2000), line: z.number().nullable(), column: z.number().nullable() })
    .nullable(),
  stack: z.array(StackFrame).max(30),
  rect: Rect,
});
export type ElementContext = z.infer<typeof ElementContext>;

export const Page = z.object({
  url: z.url({ protocol: /^https?$/ }).max(4000),
  title: text(500),
  viewport: z.object({ width: z.number(), height: z.number(), dpr: z.number() }),
  userAgent: text(1000),
  /** Commit the page was built from, when the site passes `data-commit`. */
  commit: text(100).nullable(),
});
export type Page = z.infer<typeof Page>;

export const CommentInput = z.object({
  /** Chosen by the client, so a retried request cannot create a second comment. */
  id: z.uuid(),
  body: z.string().trim().min(1).max(10_000),
  page: Page,
  /** The dragged area. Null when the reviewer clicked one element. */
  area: Rect.nullable(),
  /** The clicked element, or what is in the area. */
  elements: z.array(ElementContext).min(1).max(MAX_ELEMENTS),
});
export type CommentInput = z.infer<typeof CommentInput>;

/**
 * pending: waits until the owner approves it. open: waits for an agent. picked_up: an agent has it.
 * asked: the agent replied and waits for an answer. resolved: done. dismissed: the owner did not
 * approve it.
 */
export const CommentStatus = z.enum(["pending", "open", "picked_up", "asked", "resolved", "dismissed"]);
export type CommentStatus = z.infer<typeof CommentStatus>;

/** Shown to people and agents, so it stays on one line. */
export const Name = z.string().trim().min(1).max(80).regex(/^[^\p{C}\p{Zl}\p{Zp}]+$/u);

/**
 * reviewer: comments wait for approval. trusted: comments go straight to the agent. owner: like
 * trusted, and approves the comments of others.
 */
export const Role = z.enum(["reviewer", "trusted", "owner"]);
export type Role = z.infer<typeof Role>;

export const ReplyInput = z.object({ body: z.string().trim().min(1).max(10_000) });

export const ProjectInput = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/, "Use lowercase letters, digits and dashes"),
  /** Sites that may show the widget, such as https://example.com. */
  origins: z
    .array(z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin))
    .min(1)
    .max(20),
});
export type Project = z.infer<typeof ProjectInput>;

export const InviteInput = z.object({
  project: ProjectInput.shape.id,
  name: Name,
  role: Role.default("reviewer"),
});

export const LoginInput = z.object({ code: z.string().min(1).max(500), machine: Name });
export const AcceptInput = z.object({ invite: z.string().min(1).max(500) });

/** Someone who was invited to a project. */
export interface Person {
  id: string;
  project: string;
  name: string;
  role: Role;
  /** False until they open the invite. */
  joined: boolean;
}

/** A computer that is logged in with `thisone login`. */
export interface Machine {
  id: string;
  name: string;
  createdAt: string;
}

export interface Reply {
  id: string;
  /** Null when the agent wrote it. */
  author: string | null;
  body: string;
  createdAt: string;
}

export interface Comment extends CommentInput {
  project: string;
  author: string;
  status: CommentStatus;
  /** The machine whose agent picked it up. */
  claimedBy: string | null;
  hasScreenshot: boolean;
  createdAt: string;
  replies: Reply[];
  /** The agent's thread about this comment, when it runs on the reviewer's own machine. */
  thread?: { agent: string; /** Opens the thread in a terminal. */ command: string | null };
}

/**
 * Sent by the server over the agent WebSocket. `round` goes up each time a comment is released or
 * answered, so a session can tell that from a comment it has seen before.
 */
export type AgentMessage = { type: "comment"; comment: Comment; round: number };

/** The server closes a machine's sockets with this code when it is logged out. */
export const CLOSE_LOGGED_OUT = 4003;
/** Tells agent sessions on one machine apart, so only one of them gets a comment. */
export const SESSION_HEADER = "X-Thisone-Session";
