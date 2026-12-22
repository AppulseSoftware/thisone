import { type PointerEvent as ReactPointerEvent, useState } from "react";

/** A press that moves less is a click. */
const THRESHOLD = 4;

export interface DragOptions {
  onStart: () => void;
  /** Counts from where the press started. */
  onMove: (moved: { x: number; y: number }) => void;
  onEnd: () => void;
}

/** Props for an element that can be dragged. The buttons in it keep working. */
export function useDrag({ onStart, onMove, onEnd }: DragOptions) {
  const [isDragging, setDragging] = useState(false);

  const onPointerDown = ({ button, pointerId, clientX, clientY, currentTarget }: ReactPointerEvent) => {
    if (button !== 0) return;
    const press = new AbortController();
    const { signal } = press;
    let hasMoved = false;
    let isOver = false;

    const move = (event: PointerEvent) => {
      if (isOver) return;
      const moved = { x: event.clientX - clientX, y: event.clientY - clientY };
      if (!hasMoved) {
        if (Math.hypot(moved.x, moved.y) < THRESHOLD) return;
        hasMoved = true;
        // Otherwise an iframe under the pointer gets the rest of the drag.
        currentTarget.setPointerCapture(pointerId);
        setDragging(true);
        onStart();
      }
      onMove(moved);
    };
    const end = () => {
      isOver = true;
      if (hasMoved) {
        setDragging(false);
        onEnd();
      }
      // The click of this press comes right after it.
      setTimeout(() => press.abort());
    };
    const click = (event: MouseEvent) => {
      if (!hasMoved) return;
      event.stopPropagation();
      event.preventDefault();
    };

    addEventListener("pointermove", move, { signal, capture: true });
    addEventListener("pointerup", end, { signal, capture: true });
    addEventListener("pointercancel", end, { signal, capture: true });
    addEventListener("click", click, { signal, capture: true });
    // The bar moves away from what is below it, and browsers would then drag that link or image instead.
    addEventListener("dragstart", (event) => event.preventDefault(), { signal, capture: true });
  };

  return { "data-dragging": isDragging ? "" : undefined, onPointerDown };
}
