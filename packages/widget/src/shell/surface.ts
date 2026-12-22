import type { Rect } from "@appulse/thisone";
import { clamp, type createDock, EDGE, type Size } from "./dock.js";

/** Between the surface and what it is about. */
const GAP = 16;

/**
 * The one surface of the widget, which takes the size of its content and glides there. It is where
 * people left it, or next to `getTarget()`, and always in the window.
 */
export function createSurface(dock: ReturnType<typeof createDock>, getTarget: () => Rect | null) {
  let element: HTMLElement | null = null;
  let size: Size = { width: 0, height: 0 };

  const locate = () => {
    const target = getTarget();
    if (!target) return dock.locate(size);
    const { width, height } = size;
    const below = target.y + target.height + GAP;
    const above = target.y - GAP - height;
    const fitsBelow = below + height <= innerHeight - EDGE;
    const right = target.x + target.width + GAP;
    // Next to a high target, so what is above it stays visible too.
    if (!fitsBelow && target.height > height / 2 && right + width <= innerWidth - EDGE) {
      return { x: right, y: clamp(target.y, EDGE, innerHeight - height - EDGE) };
    }
    const top = fitsBelow || above < EDGE ? below : above;
    return {
      x: clamp(target.x, EDGE, innerWidth - width - EDGE),
      y: clamp(top, EDGE, innerHeight - height - EDGE),
    };
  };

  const place = (glide: boolean) => {
    if (!element) return;
    const corner = locate();
    // Attached to the corner that stays in place, so a new size does not move it.
    const { x, y } = dock.get();
    const moveX = x === "left" ? corner.x : corner.x + size.width - innerWidth;
    const moveY = y === "top" ? corner.y : corner.y + size.height - innerHeight;
    // Before the rest, because this decides whether that is a transition.
    element.toggleAttribute("data-glide", glide && element.style.translate !== "");
    Object.assign(element.style, {
      left: x === "left" ? "0" : "auto",
      right: x === "right" ? "0" : "auto",
      top: y === "top" ? "0" : "auto",
      bottom: y === "bottom" ? "0" : "auto",
      translate: `${moveX}px ${moveY}px`,
    });
  };

  return {
    place,
    /** Fits it around its content. */
    fit(surface: HTMLElement, content: HTMLElement) {
      element = surface;
      size = { width: Math.ceil(content.offsetWidth), height: Math.ceil(content.offsetHeight) };
      Object.assign(surface.style, { width: `${size.width}px`, height: `${size.height}px` });
      place(true);
    },
    /** `moved` counts from where the drag started. */
    drag(moved: { x: number; y: number }) {
      dock.drag(moved, size);
      place(false);
    },
    drop() {
      dock.drop(size);
      place(false);
      // The glide starts from where it was dropped, so the browser has to have seen that first.
      element?.getBoundingClientRect();
      dock.snap();
      place(true);
    },
  };
}
