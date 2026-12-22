import type { SelectionContext, CommentStatus, Rect } from "@appulse/thisone";

// The page selects, takes screenshots, and shows the bar, the pins and the surface of the dialog. The
// iframe has the session, the comments and the form. They talk over a MessageChannel, so other scripts
// on the page cannot listen in. The page can read what it gets, so it gets no text or names.

/** The iframe posts this to the page when it can take a `Hello`. */
export const READY = "thisone:ready";

export interface Hello {
  type: "thisone:hello";
  url: string;
  /** From the link that was just opened. */
  invite: string | null;
}

/** Marks a comment on the page. */
export interface Pin {
  id: string;
  /** First letter of the author. */
  initial: string;
  label: string;
  status: CommentStatus;
  selectors: string[];
  /** Where it points at, as a part of the width and height of the elements. */
  at: { x: number; y: number };
}

export interface Status {
  /**
   * dock: the bar, with the list in it when that is open. hint: while selecting. composer: a new
   * comment. thread: one comment, next to its pin. notice: why there is nothing else.
   */
  view: "dock" | "hint" | "composer" | "thread" | "notice";
  /** The comment of the thread. */
  openId: string | null;
  count: number;
  busy: "working" | "asked" | null;
}

export type ToFrame =
  | { type: "url"; url: string }
  /** Someone pressed Comment, or the site did it for them. Then the form does not take the focus. */
  | { type: "start"; bySite: boolean }
  /** Text the site puts in the form. */
  | { type: "draft"; body: string }
  | { type: "stop" }
  /** Someone clicked a pin, or closed its thread. */
  | { type: "open"; id: string | null }
  /** The form can be seen now. Browsers do not focus a field in an iframe before that. */
  | { type: "write" }
  | { type: "selected"; rect: Rect }
  | { type: "cancelled" }
  | { type: "context"; context: SelectionContext }
  | { type: "screenshot"; image: Blob }
  | { type: "failed"; what: "context" | "screenshot" };

export type ToPage =
  | { type: "select" }
  | { type: "cancel" }
  /** A comment was sent. */
  | { type: "sent" }
  | ({ type: "status" } & Status)
  /** How high the iframe has to be to show everything. */
  | { type: "height"; height: number }
  | { type: "pins"; pins: Pin[] }
  /** Points at what a comment is about. Null when it is over. */
  | { type: "show"; selectors: string[] | null; scroll: boolean }
  /** There is no session, so the widget has no use here. */
  | { type: "signed-out" };
