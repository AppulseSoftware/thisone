import type { Rect } from "@appulse/thisone-protocol";
import { getElementAtPoint, isElementGrabbable } from "react-grab/primitives";
import { findElementsInArea } from "./area.js";

export interface SelectOptions {
  /** Elements that cannot be selected, such as your own toolbar. */
  ignore?: (element: Element) => boolean;
  signal?: AbortSignal;
  /**
   * Draws what is about to be selected, after every move. Gets null when there is nothing to show.
   * Without it there is a plain outline, in the color of the CSS variable `--thisone-accent`.
   */
  highlight?: (target: Target | null) => void;
}

/** What gets selected when the user clicks, or releases the drag. */
export interface Target {
  /** The hovered element or the dragged area in the viewport, in CSS pixels. */
  rect: Rect;
  dragging: boolean;
  /** Looks at the whole page during a drag, so call it at most once per frame. */
  getElements: () => Element[];
}

export interface Selection {
  /** The clicked element, or what is in the dragged area. Never empty. */
  elements: Element[];
  /** The dragged area in the viewport, in CSS pixels. Null after a click. */
  area: Rect | null;
}

type Point = { x: number; y: number };

const BLOCKED_EVENTS = [
  "mousedown",
  "mouseup",
  "click",
  "touchstart",
  "touchend",
  "dblclick",
  "contextmenu",
] as const;

/** A pointer that moves less than this is a click, not a drag. */
const DRAG_THRESHOLD_PX = 5;
/** The click that follows a pointerup must not reach the page either. Touch may not send one. */
const CLICK_GRACE_MS = 300;

/**
 * Lets the user click an element or drag an area, and keeps the page from reacting to it. Resolves
 * to null when the user presses Escape or `signal` aborts.
 */
export function select(options: SelectOptions = {}): Promise<Selection | null> {
  const { ignore, signal } = options;
  if (signal?.aborted) return Promise.resolve(null);
  const outline = options.highlight ? null : createOutline();
  const highlight = options.highlight ?? outline?.show;

  const cursor = new CSSStyleSheet();
  cursor.replaceSync("* { cursor: crosshair !important; }");
  document.adoptedStyleSheets.push(cursor);

  const isSelectable = (element: Element) =>
    element !== outline?.element && !ignore?.(element) && isElementGrabbable(element);
  const elementAt = ({ x, y }: Point) => getElementAtPoint(x, y, { filter: isSelectable });
  const elementTarget = (element: Element | null): Target | null =>
    element && {
      rect: toRect(element.getBoundingClientRect()),
      dragging: false,
      getElements: () => [element],
    };
  const areaTarget = (area: Rect): Target => ({
    rect: area,
    dragging: true,
    getElements: () => findElementsInArea(area, isSelectable),
  });
  const isIgnored = (event: Event) => {
    const target = event.composedPath()[0];
    return target instanceof Element && ignore?.(target) === true;
  };

  return new Promise((resolve) => {
    const selecting = new AbortController();
    const blocking = new AbortController();
    const listen = { capture: true, passive: false } as const;
    let start: Point | null = null;
    let dragging = false;

    const finish = (selection: Selection | null) => {
      selecting.abort();
      highlight?.(null);
      outline?.element.remove();
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== cursor);
      setTimeout(() => blocking.abort(), CLICK_GRACE_MS);
      resolve(selection);
    };
    const block = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const on = <T extends "pointerdown" | "pointermove" | "pointerup" | "pointercancel" | "keydown">(
      type: T,
      handler: (event: WindowEventMap[T]) => void,
    ) => window.addEventListener(type, handler, { ...listen, signal: selecting.signal });

    for (const type of BLOCKED_EVENTS) {
      window.addEventListener(
        type,
        (event) => {
          if (!isIgnored(event)) block(event);
        },
        { ...listen, signal: blocking.signal },
      );
    }

    on("pointerdown", (event) => {
      if (isIgnored(event)) return;
      block(event);
      if (!event.isPrimary || event.button !== 0) return;
      start = pointOf(event);
      // A finger does not hover first.
      highlight?.(elementTarget(elementAt(start)));
    });
    on("pointermove", (event) => {
      if (start && event.buttons === 0) {
        // The button was released where we could not see it.
        start = null;
        dragging = false;
      }
      const point = pointOf(event);
      if (start && distance(start, point) >= DRAG_THRESHOLD_PX) dragging = true;
      highlight?.(start && dragging ? areaTarget(areaBetween(start, point)) : elementTarget(elementAt(point)));
      if (start) block(event);
    });
    on("pointerup", (event) => {
      if (!start || !event.isPrimary) return;
      block(event);
      const area = dragging ? areaBetween(start, pointOf(event)) : null;
      const element = area ? null : elementAt(start);
      if (area) finish({ elements: findElementsInArea(area, isSelectable), area });
      else if (element) finish({ elements: [element], area: null });
      else start = null;
    });
    on("pointercancel", () => {
      start = null;
      dragging = false;
      highlight?.(null);
    });
    on("keydown", (event) => {
      if (event.key !== "Escape") return;
      block(event);
      finish(null);
    });
    signal?.addEventListener("abort", () => finish(null), { signal: selecting.signal });
  });
}

/** A drag can leave the window, but what is outside it cannot be selected. */
function pointOf(event: PointerEvent): Point {
  return {
    x: Math.max(0, Math.min(event.clientX, window.innerWidth)),
    y: Math.max(0, Math.min(event.clientY, window.innerHeight)),
  };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function areaBetween(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

function toRect({ x, y, width, height }: DOMRect): Rect {
  return { x, y, width, height };
}

function createOutline() {
  const element = document.createElement("div");
  element.style.cssText =
    "all:initial;position:fixed;display:none;box-sizing:border-box;pointer-events:none;" +
    "z-index:2147483647;border:2px solid var(--thisone-accent,#2563eb);border-radius:3px;" +
    "background:color-mix(in srgb,var(--thisone-accent,#2563eb) 12%,transparent)";
  document.documentElement.append(element);
  const show = (target: Target | null) => {
    element.style.display = target ? "block" : "none";
    if (!target) return;
    const { x, y, width, height } = target.rect;
    Object.assign(element.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
  };
  return { element, show };
}
