import type { Rect } from "@appulse/thisone-protocol";
import { MAX_ELEMENTS } from "@appulse/thisone-protocol/limits";
import { getElementAtPoint } from "react-grab/primitives";

/**
 * People drag roughly, so an element counts as selected when this much of its width and this much of
 * its height are in the area.
 */
const MIN_COVERAGE = 0.75;

/**
 * The outermost elements in `area`. When there are none, or too many to describe one by one, the
 * smallest element around them instead.
 */
export function findElementsInArea(area: Rect, isSelectable: (element: Element) => boolean): Element[] {
  const found: Element[] = [];
  const visit = (element: Element) => {
    if (
      coverage(element.getBoundingClientRect(), area) >= MIN_COVERAGE &&
      isSelectable(element) &&
      isOnTop(element, isSelectable)
    ) {
      found.push(element);
      return;
    }
    // Children can stick out of their parent, so a parent outside the area says nothing.
    if (element instanceof SVGElement) return;
    for (const child of element.shadowRoot?.children ?? []) visit(child);
    for (const child of element.children) visit(child);
  };
  visit(document.body);

  if (found.length > 0 && found.length <= MAX_ELEMENTS) return found;
  return [findContainer(area, isSelectable)];
}

function findContainer(area: Rect, isSelectable: (element: Element) => boolean): Element {
  const { x, y } = centerOf(area);
  let element = getElementAtPoint(x, y, { filter: isSelectable });
  while (element && !contains(element.getBoundingClientRect(), area)) element = parentOf(element);
  return element ?? document.body;
}

/** False for elements behind something else, such as the page behind a dialog. */
function isOnTop(element: Element, isSelectable: (element: Element) => boolean): boolean {
  const { x, y } = centerOf(element.getBoundingClientRect());
  const top = getElementAtPoint(x, y, { filter: isSelectable });
  // Null when the center is outside the viewport, or nothing there can be hit.
  return !top || isInside(top, element) || isInside(element, top);
}

function isInside(element: Element, ancestor: Element): boolean {
  for (let node: Element | null = element; node; node = parentOf(node)) {
    if (node === ancestor) return true;
  }
  return false;
}

/** The parent, crossing from a shadow root to its host. */
function parentOf(element: Element): Element | null {
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

/** How much of the width or of the height is in the area, whichever is less. */
function coverage(rect: DOMRect, area: Rect): number {
  if (rect.width === 0 || rect.height === 0) return 0;
  const width = Math.min(rect.right, area.x + area.width) - Math.max(rect.x, area.x);
  const height = Math.min(rect.bottom, area.y + area.height) - Math.max(rect.y, area.y);
  return Math.max(0, Math.min(width / rect.width, height / rect.height));
}

function contains(rect: DOMRect, area: Rect): boolean {
  return (
    rect.x <= area.x &&
    rect.y <= area.y &&
    rect.right >= area.x + area.width &&
    rect.bottom >= area.y + area.height
  );
}

function centerOf(rect: Rect): { x: number; y: number } {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}
