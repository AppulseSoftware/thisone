import { around, findAll } from "./elements.js";
import type { Pin } from "./messages.js";
import { clamp } from "./shell/dock.js";

const SIZE = 30;
/** How far a pin covers the corner it points at. */
const OVERLAP = 7;
/** Between pins at the same spot. */
const STACK = 20;
const LOOK_MS = 400;

export const PIN_STYLES = `
  .pins { position: absolute; top: 0; left: 0; z-index: 2147483644; }
  .pin {
    position: absolute; top: 0; left: 0; display: grid; place-items: center; width: ${SIZE}px; height: ${SIZE}px;
    padding: 0; border: 0; border-radius: 15px 15px 15px 5px; background: var(--ink); color: var(--paper);
    font: 700 13px/1 system-ui, sans-serif; cursor: pointer; transform-origin: 0 100%;
    box-shadow: 0 0 0 2px var(--tone), 0 3px 8px rgb(15 10 25 / .35);
    transition: scale .3s var(--glide), opacity .2s, background .2s, color .2s;
    animation: pin-arrive .5s var(--glide);
  }
  @keyframes pin-arrive { from { scale: 0; } }
  .pin[data-hidden] { opacity: 0; visibility: hidden; }
  .pin:hover, .pin:focus-visible, .pin[data-open] { scale: 1.16; z-index: 1; }
  .pin:focus-visible { outline: 2px solid var(--paper); outline-offset: 4px; }
  .pin[data-status="open"] { --tone: var(--quiet); }
  .pin[data-status="pending"] { --tone: var(--wait); }
  .pin[data-status="picked_up"] { --tone: var(--accent); }
  .pin[data-status="asked"] { --tone: var(--wait); background: var(--wait); color: var(--ink); }
  .pin[data-status="resolved"] { --tone: var(--done); }
  /* A beacon, while an agent works on it or waits for an answer. */
  .pin:is([data-status="picked_up"], [data-status="asked"])::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
    animation: pin-beacon 1.8s ease-out infinite;
  }
  @keyframes pin-beacon {
    from { box-shadow: 0 0 0 2px var(--tone); opacity: .8; }
    to { box-shadow: 0 0 0 18px var(--tone); opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) { .pin, .pin::before { animation: none; transition: none; } }
`;

interface Placed {
  pin: Pin;
  button: HTMLButtonElement;
  elements: Element[];
}

/** Marks where on the page the comments are. */
export function createPins({ onOpen, signal }: { onOpen: (pin: Pin) => void; signal: AbortSignal }) {
  const container = document.createElement("div");
  container.className = "pins";
  const placed = new Map<string, Placed>();
  /** Knows about scroll containers too, so there is no pin for what is scrolled out of one. */
  const inView = new Map<Element, boolean>();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) inView.set(target, isIntersecting);
    follow();
  });

  const create = (pin: Pin): Placed => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pin";
    const entry: Placed = { pin, button, elements: [] };
    button.addEventListener("click", () => onOpen(entry.pin));
    container.append(button);
    return entry;
  };

  /** Finds the elements again when the page has replaced them. */
  const look = () => {
    for (const entry of placed.values()) {
      if (entry.elements.length > 0 && entry.elements.every((element) => element.isConnected)) continue;
      entry.elements = findAll(entry.pin.selectors);
      for (const element of entry.elements) observer.observe(element);
    }
    for (const element of inView.keys()) {
      if (element.isConnected) continue;
      observer.unobserve(element);
      inView.delete(element);
    }
    follow();
  };

  const follow = () => {
    if (placed.size === 0) return;
    // The container scrolls with the page, so pins do not lag behind. This is where it is now.
    const origin = container.getBoundingClientRect();
    const right = document.documentElement.scrollWidth - SIZE - 4;
    const taken = new Map<string, number>();
    for (const { pin, button, elements } of placed.values()) {
      const isVisible = elements.some((element) => inView.get(element) && element.checkVisibility());
      button.toggleAttribute("data-hidden", !isVisible);
      if (!isVisible) continue;
      const target = around(elements);
      const x = target.x + target.width * pin.at.x - origin.x - OVERLAP;
      const y = target.y + target.height * pin.at.y - origin.y - SIZE + OVERLAP;
      const spot = `${Math.round(x)},${Math.round(y)}`;
      const before = taken.get(spot) ?? 0;
      taken.set(spot, before + 1);
      // Inside the page, because a pin past its edge would make the page scroll.
      const left = clamp(x, 4, right) - before * STACK;
      // Not `transform`, because `scale` would then also scale the distance.
      button.style.translate = `${Math.round(left)}px ${Math.round(Math.max(4, y))}px`;
    }
  };

  let moving = 0;
  const onMove = () => {
    if (placed.size === 0) return;
    cancelAnimationFrame(moving);
    moving = requestAnimationFrame(follow);
  };
  addEventListener("scroll", onMove, { passive: true, capture: true, signal });
  addEventListener("resize", onMove, { signal });
  // A page can change its layout at any time without telling.
  const timer = setInterval(() => {
    if (placed.size > 0 && !document.hidden) look();
  }, LOOK_MS);
  signal.addEventListener("abort", () => {
    clearInterval(timer);
    observer.disconnect();
  });

  return {
    container,
    set(pins: Pin[], openId: string | null) {
      const ids = new Set(pins.map((pin) => pin.id));
      for (const [id, { button }] of placed) {
        if (ids.has(id)) continue;
        button.remove();
        placed.delete(id);
      }
      for (const pin of pins) {
        const entry = placed.get(pin.id) ?? create(pin);
        placed.set(pin.id, entry);
        entry.pin = pin;
        const { button } = entry;
        button.textContent = pin.initial;
        button.ariaLabel = pin.label;
        button.dataset.status = pin.status;
        button.toggleAttribute("data-open", pin.id === openId);
      }
      look();
    },
    rectOf: (id: string) => placed.get(id)?.button.getBoundingClientRect() ?? null,
  };
}
