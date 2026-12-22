import type { Rect } from "@appulse/thisone";

/** The page may have changed since the comment was written, so some can be gone. */
export function findAll(selectors: string[]): Element[] {
  return selectors.map(find).filter((element) => element !== null);
}

function find(selector: string): Element | null {
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}

export function around(elements: Element[]): Rect {
  const rects = elements.map((element) => element.getBoundingClientRect());
  const x = Math.min(...rects.map((rect) => rect.left));
  const y = Math.min(...rects.map((rect) => rect.top));
  return {
    x,
    y,
    width: Math.max(...rects.map((rect) => rect.right)) - x,
    height: Math.max(...rects.map((rect) => rect.bottom)) - y,
  };
}
