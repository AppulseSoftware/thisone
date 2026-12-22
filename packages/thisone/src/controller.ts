import type { Comment, Rect } from "@appulse/thisone-protocol";
import type { PageSelection, SelectionSource } from "./source.js";
import type { Transport } from "./transport.js";

export interface Screenshot {
  image: Blob;
  /** Size of the page in the image, in CSS pixels like `rect`. The image can have more pixels. */
  width: number;
  height: number;
}

export interface ThisoneState {
  /** selecting: choosing a part of the page. composing: writing the comment about it. */
  phase: "idle" | "selecting" | "composing" | "sending";
  /** What the comment is about, in the viewport. Null while idle or selecting. */
  rect: Rect | null;
  /** What the page looked like. Null until it is ready, which can be while someone is writing. */
  screenshot: Screenshot | null;
  /** Why the comment was not sent. */
  error: string | null;
  /** Comments on this page, oldest first. */
  comments: Comment[];
  /** Why the comments could not be loaded. */
  commentsError: string | null;
}

export interface ThisoneOptions {
  transport: Transport;
  /** Where people select. Use `pageSource()` for the current page. */
  source: SelectionSource;
  /** Address of the page whose comments are shown. */
  getUrl?: () => string;
  refreshMs?: number;
}

/** The behaviour of the comment tool, without any UI. */
export interface ThisoneController {
  getState(): ThisoneState;
  /** Calls `listener` after every change. Returns a function that stops it. */
  subscribe(listener: () => void): () => void;
  /** Keeps the comments up to date. Returns a function that stops it. */
  connect(): () => void;
  /** Lets someone select something, and then moves on to composing. */
  start(): Promise<void>;
  /** Stops selecting or composing. */
  cancel(): void;
  /** Resolves to true when the comment was sent. Otherwise `state.error` says why not. */
  submit(body: string, options?: { screenshot?: boolean }): Promise<boolean>;
  refresh(): Promise<void>;
  /** Null when this person may not approve comments. */
  review: ((id: string, decision: "approve" | "dismiss") => Promise<void>) | null;
  /** Answers the agent. Null when the backend cannot do that. */
  reply: ((id: string, body: string) => Promise<void>) | null;
  /** Marks a comment as done. Null when the backend cannot do that. */
  resolve: ((id: string) => Promise<void>) | null;
}

export function createThisone(options: ThisoneOptions): ThisoneController {
  const { transport, source, getUrl = () => location.href, refreshMs = 4000 } = options;
  const listeners = new Set<() => void>();
  let state: ThisoneState = {
    phase: "idle",
    rect: null,
    screenshot: null,
    error: null,
    comments: [],
    commentsError: null,
  };
  let selecting: AbortController | null = null;
  let draft: (PageSelection & { id: string }) | null = null;

  const update = (change: Partial<ThisoneState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };
  const toIdle = () => {
    draft = null;
    update({ phase: "idle", rect: null, screenshot: null, error: null });
  };

  const showScreenshot = async (of: PageSelection & { id: string }) => {
    try {
      const [image, { page }] = await Promise.all([of.screenshot, of.context]);
      const { width, height } = page.viewport;
      if (draft === of) update({ screenshot: { image, width, height } });
    } catch {
      // `submit` reports it, because only then is it clear that it was needed.
    }
  };

  const refresh = async () => {
    if (!transport.list) return;
    const url = getUrl();
    try {
      const comments = await transport.list(url);
      // The page can change its address while this loads.
      if (url === getUrl()) update({ comments, commentsError: null });
    } catch (error) {
      update({ commentsError: messageOf(error) });
    }
  };

  /** The comments show the result, so they are loaded again after it. */
  const thenRefresh = <T extends unknown[]>(action: ((...args: T) => Promise<void>) | undefined) =>
    action
      ? async (...args: T) => {
          await action(...args);
          await refresh();
        }
      : null;

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    connect() {
      void refresh();
      const timer = setInterval(() => {
        if (!document.hidden) void refresh();
      }, refreshMs);
      return () => clearInterval(timer);
    },
    async start() {
      if (state.phase !== "idle") return;
      const current = new AbortController();
      selecting = current;
      update({ phase: "selecting", error: null });
      try {
        const selection = await source(current.signal);
        if (current.signal.aborted) return;
        if (!selection) return toIdle();
        // One id for every attempt, so a retry cannot create a second comment.
        draft = { ...selection, id: crypto.randomUUID() };
        update({ phase: "composing", rect: selection.rect });
        void showScreenshot(draft);
      } catch (error) {
        if (current.signal.aborted) return;
        toIdle();
        throw error;
      }
    },
    cancel() {
      if (state.phase === "sending") return;
      selecting?.abort();
      toIdle();
    },
    async submit(body, { screenshot = true } = {}) {
      if (state.phase !== "composing" || !draft || !body.trim()) return false;
      const { id, ...selection } = draft;
      update({ phase: "sending", error: null });
      try {
        const context = await selection.context;
        const image = screenshot
          ? await selection.screenshot.catch(() => {
              throw new Error("The screenshot failed. You can send the comment without it.");
            })
          : null;
        await transport.send({ ...context, id, body: body.trim() }, image);
      } catch (error) {
        update({ phase: "composing", error: messageOf(error) });
        return false;
      }
      toIdle();
      await refresh();
      return true;
    },
    refresh,
    review: thenRefresh(transport.review?.bind(transport)),
    reply: thenRefresh(transport.reply?.bind(transport)),
    resolve: thenRefresh(transport.resolve?.bind(transport)),
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
