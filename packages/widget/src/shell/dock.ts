import { remembered } from "../storage.js";

export interface Size {
  width: number;
  height: number;
}

/** Where the bar is. People can drag it. */
export interface Dock {
  /** The corner that stays in place while the surface changes its size, so it opens away from it. */
  x: "left" | "right";
  y: "top" | "bottom";
  /** Height the surface can take without leaving the window. */
  room: number;
}

/** The least there is between the surface and the edge of the window. */
export const EDGE = 8;
/** Between the bar and the edge it snaps to. */
const MARGIN = 20;
/** With this much height above it, the list opens upwards even when there is more below it. */
const ENOUGH_ROOM = 520;

/** Measured from the two nearest edges, so it stays near them when the window changes its size. */
type Position = Pick<Dock, "x" | "y"> & { dx: number; dy: number };

/** Remembers where the bar is, and keeps it inside the window. */
export function createDock() {
  let position = read() ?? { x: "right", y: "bottom", dx: MARGIN, dy: MARGIN };
  let dragStart: Position | null = null;

  /** Where the surface goes when it has this size. */
  const locate = (size: Size) => {
    const { dx, dy } = inside(position, size);
    return {
      x: position.x === "left" ? dx : innerWidth - size.width - dx,
      y: position.y === "top" ? dy : innerHeight - size.height - dy,
    };
  };

  const dock = {
    onChange: () => {},
    get: (): Dock => ({
      x: position.x,
      y: position.y,
      room: innerHeight - clamp(position.dy, EDGE, innerHeight) - EDGE,
    }),
    locate,
    /** `moved` counts from where the drag started. */
    drag(moved: { x: number; y: number }, size: Size) {
      dragStart ??= inside(position, size);
      const { x, y, dx, dy } = dragStart;
      const wanted = {
        x,
        y,
        dx: dx + (x === "left" ? moved.x : -moved.x),
        dy: dy + (y === "top" ? moved.y : -moved.y),
      };
      position = inside(wanted, size);
    },
    /** Picks the corner to open from. */
    drop(size: Size) {
      if (!dragStart) return;
      dragStart = null;
      const { x, y } = locate(size);
      const fromRight = innerWidth - size.width - x;
      const fromBottom = innerHeight - size.height - y;
      const above = y + size.height;
      const opensUp = above >= ENOUGH_ROOM || above >= innerHeight - y;
      position = {
        x: x < fromRight ? "left" : "right",
        y: opensUp ? "bottom" : "top",
        dx: Math.min(x, fromRight),
        dy: opensUp ? fromBottom : y,
      };
      dock.onChange();
    },
    /** Moves to the side it is nearest to. */
    snap() {
      position = { ...position, dx: MARGIN, dy: Math.max(MARGIN, position.dy) };
      stored.set(JSON.stringify(position));
      dock.onChange();
    },
  };
  return dock;
}

function inside(position: Position, { width, height }: Size): Position {
  return {
    ...position,
    dx: clamp(position.dx, EDGE, innerWidth - width - EDGE),
    dy: clamp(position.dy, EDGE, innerHeight - height - EDGE),
  };
}

/** `min` wins when there is no room for both. */
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

const stored = remembered("localStorage", "thisone-dock");

function read(): Position | null {
  try {
    const { x, y, dx, dy } = JSON.parse(stored.get() ?? "null");
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    return { x: x === "left" ? "left" : "right", y: y === "top" ? "top" : "bottom", dx, dy };
  } catch {
    return null;
  }
}
