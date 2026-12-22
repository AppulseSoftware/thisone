import type { Rect, Target } from "@appulse/thisone";

export const HIGHLIGHT_STYLES = `
  .highlight, .part {
    position: fixed; top: 0; left: 0; box-sizing: border-box; pointer-events: none;
  }
  .highlight {
    z-index: 2147483646; opacity: 0;
    box-shadow: 0 0 0 1px var(--accent), 0 0 0 200vmax rgb(20 16 30 / var(--dim, 0));
    transition: opacity .16s, box-shadow .3s;
  }
  .highlight[data-mode] { opacity: 1; }
  .highlight[data-mode="aim"] { --dim: .22; }
  .highlight[data-mode="locked"] { --dim: .42; }
  .highlight[data-mode="show"] { --dim: .3; }
  .highlight[data-calm] { --dim: 0; }
  .highlight[data-glide] {
    transition: opacity .16s, box-shadow .3s,
      border-radius .24s, transform .24s var(--glide), width .24s var(--glide), height .24s var(--glide);
  }

  .corner {
    position: absolute; width: 16px; height: 16px; border: 3px solid var(--accent);
    transition: translate .32s var(--glide);
  }
  .corner:nth-child(1) { top: -7px; left: -7px; border-width: 3px 0 0 3px; border-radius: 6px 0 0; }
  .corner:nth-child(2) { top: -7px; right: -7px; border-width: 3px 3px 0 0; border-radius: 0 6px 0 0; }
  .corner:nth-child(3) { bottom: -7px; right: -7px; border-width: 0 3px 3px 0; border-radius: 0 0 6px; }
  .corner:nth-child(4) { bottom: -7px; left: -7px; border-width: 0 0 3px 3px; border-radius: 0 0 0 6px; }
  /* The corners close in on what was picked, like a camera that found its focus. */
  .highlight[data-mode="aim"] .corner:nth-child(1) { translate: -4px -4px; }
  .highlight[data-mode="aim"] .corner:nth-child(2) { translate: 4px -4px; }
  .highlight[data-mode="aim"] .corner:nth-child(3) { translate: 4px 4px; }
  .highlight[data-mode="aim"] .corner:nth-child(4) { translate: -4px 4px; }

  .flash { position: absolute; inset: 0; border-radius: inherit; background: #fff; opacity: 0; }
  .highlight[data-mode="locked"] .flash { animation: flash .5s ease-out; }
  @keyframes flash { from { opacity: .85; } }

  .label {
    position: absolute; left: -10px; bottom: calc(100% + 16px); display: flex; gap: 8px;
    padding: 5px 9px; border-radius: 8px; background: var(--ink); color: var(--paper);
    font: 600 12px/1.3 system-ui, sans-serif; font-variant-numeric: tabular-nums; white-space: nowrap;
  }
  .label[data-below] { top: calc(100% + 16px); bottom: auto; }
  .label span { color: var(--quiet); font-weight: 500; }
  .highlight:not([data-mode="aim"]) .label { display: none; }

  .part {
    z-index: 2147483645; outline: 1.5px solid var(--accent); outline-offset: 2px;
    background: color-mix(in oklab, var(--accent) 16%, transparent);
  }
  /* The drag is over an empty spot, so this is what is around it. */
  .part[data-around] { background: none; outline-style: dashed; }
  @media (prefers-reduced-motion: reduce) {
    .highlight, .highlight[data-glide], .corner { transition: none; }
    .highlight[data-mode="locked"] .flash { animation: none; }
  }
`;

export interface Highlight {
  elements: HTMLElement[];
  /** Follows the pointer while someone selects. */
  aim(target: Target | null): void;
  /** locked: picked, for a new comment. show: what an existing comment is about. */
  mark(rect: Rect, mode: "locked" | "show", radius?: string): void;
  /** Whether the rest of the page keeps its brightness. */
  setCalm(isCalm: boolean): void;
  /** Moves along with the page. */
  follow(rect: Rect): void;
  clear(): void;
}

/** A spotlight on one part of the page. */
export function createHighlight(): Highlight {
  const box = document.createElement("div");
  box.className = "highlight";
  box.innerHTML = `${'<i class="corner"></i>'.repeat(4)}<i class="flash"></i><div class="label"></div>`;
  const label = box.lastElementChild as HTMLElement;
  // What a drag selects so far.
  const parts = document.createElement("div");
  let frame = 0;

  const move = (rect: Rect, glide: boolean, radius?: string) => {
    // The first position is not a move.
    box.toggleAttribute("data-glide", glide && box.dataset.mode !== undefined);
    setBox(box, rect);
    if (radius !== undefined) box.style.borderRadius = radius;
  };
  const describe = (name: string, { y, width, height }: Rect) => {
    const size = document.createElement("span");
    size.textContent = `${Math.round(width)} × ${Math.round(height)}`;
    label.replaceChildren(name, size);
    label.toggleAttribute("data-below", y < 44);
  };
  const stopLooking = () => {
    cancelAnimationFrame(frame);
    parts.replaceChildren();
  };

  return {
    elements: [parts, box],
    aim(target) {
      cancelAnimationFrame(frame);
      if (!target) return this.clear();
      const { rect, dragging, getElements } = target;
      const element = dragging ? null : getElements()[0];
      move(rect, !dragging, element ? getComputedStyle(element).borderRadius : "4px");
      box.dataset.mode = "aim";
      if (!dragging) {
        parts.replaceChildren();
        return describe(element?.localName ?? "", rect);
      }
      frame = requestAnimationFrame(() => {
        const elements = getElements();
        describe(elements.length === 1 ? "1 element" : `${elements.length} elements`, rect);
        parts.replaceChildren(
          ...elements.map((element) => {
            const part = document.createElement("div");
            part.className = "part";
            const outer = element.getBoundingClientRect();
            setBox(part, outer);
            part.toggleAttribute("data-around", outer.width > rect.width && outer.height > rect.height);
            part.style.borderRadius = getComputedStyle(element).borderRadius;
            return part;
          }),
        );
      });
    },
    mark(rect, mode, radius) {
      stopLooking();
      move(rect, mode === "show", radius);
      box.dataset.mode = mode;
    },
    setCalm: (isCalm) => void box.toggleAttribute("data-calm", isCalm),
    follow: (rect) => move(rect, false),
    clear() {
      stopLooking();
      delete box.dataset.mode;
    },
  };
}

function setBox(element: HTMLElement, { x, y, width, height }: Rect) {
  Object.assign(element.style, {
    transform: `translate(${x}px, ${y}px)`,
    width: `${width}px`,
    height: `${height}px`,
  });
}
