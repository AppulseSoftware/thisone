import type { CommentInput, Rect } from "@appulse/thisone-protocol";
import { getContext } from "./context.js";
import { isIgnored } from "./ignore.js";
import { takeScreenshot } from "./screenshot.js";
import { type Selection, type SelectOptions, select } from "./select.js";

export type SelectionContext = Omit<CommentInput, "id" | "body">;

/** What someone selected. The promises settle while the comment is being written. */
export interface PageSelection {
  /** The selection in the viewport, in CSS pixels. */
  rect: Rect;
  context: Promise<SelectionContext>;
  screenshot: Promise<Blob>;
}

/** Lets someone select a part of a page. Resolves to null when they cancel. */
export type SelectionSource = (signal: AbortSignal) => Promise<PageSelection | null>;

export interface PageSourceOptions {
  /** Commit the page was built from, so the agent looks at the right code. */
  commit?: string | null;
  /** Draws what is about to be selected, instead of the plain outline. */
  highlight?: SelectOptions["highlight"];
}

/** Selects in the current page. */
export function pageSource(options: PageSourceOptions = {}): SelectionSource {
  const { commit = null, highlight } = options;
  return async (signal) => {
    const selection = await select({ signal, ignore: isIgnored, highlight });
    return selection && describeSelection(selection, commit);
  };
}

/** Reads what is selected, and takes a screenshot of the page around it. */
export function describeSelection({ elements, area }: Selection, commit: string | null = null): PageSelection {
  const { x, y, width, height } = area ?? (elements[0] as Element).getBoundingClientRect();
  const rect = { x, y, width, height };

  // Both start right away, so they show the page as it was at that moment.
  const page = {
    url: location.href,
    title: document.title.slice(0, 500),
    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
    userAgent: navigator.userAgent.slice(0, 1000),
    commit,
  };
  const context = Promise.all(elements.map(getContext)).then((contexts) => ({ page, area, elements: contexts }));
  const screenshot = takeScreenshot({ highlight: rect, exclude: isIgnored });
  // They are awaited on submit; until then a failure must not count as unhandled.
  context.catch(() => {});
  screenshot.catch(() => {});
  return { rect, context, screenshot };
}
