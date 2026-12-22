import {
  describeSelection,
  IGNORE_ATTRIBUTE,
  type PageSelection,
  pageSource,
  type Rect,
  type Target,
} from "@appulse/thisone";
import { createRoot } from "react-dom/client";
import { around, findAll } from "./elements.js";
import { createHighlight } from "./highlight.js";
import { type Hello, type Pin, READY, type ToFrame, type ToPage } from "./messages.js";
import { createPins } from "./pins.js";
import { createDock } from "./shell/dock.js";
import { Shell } from "./shell/shell.js";
import { createStore, type ShellState } from "./shell/state.js";
import { STYLES } from "./shell/styles.js";
import { createSurface } from "./shell/surface.js";
import { remembered } from "./storage.js";

export interface WidgetOptions {
  /** Address of the page in the iframe. It calls `mountFrame`, or is the one of a Thisone server. */
  frame: string;
  /** Commit the page was built from. */
  commit?: string | null;
  invite?: string | null;
  onSignedOut?: () => void;
  /** Someone wants to see the page without the widget for a while. */
  onHidden?: () => void;
}

/** For the site around the widget. */
export interface Widget {
  /** Opens the form about `element`. It does not take the focus. */
  compose(element: Element): void;
  /** Puts text in the form, unless someone is writing in it. */
  draft(body: string): void;
  /** Closes the form or the list. */
  close(): void;
}

/** The list stays open when the page reloads, which a change by the agent can cause. */
const storedList = remembered("sessionStorage", "thisone-list");
/** Pins are there unless someone turned them off. */
const storedPins = remembered("localStorage", "thisone-pins");

/**
 * Adds the widget to the page, in a shadow root so its styles and those of the site stay apart. That
 * does not stop scripts, so the comments, the form and the session are in an iframe in there.
 */
export function mountWidget(options: WidgetOptions): Widget {
  const { commit = null, onSignedOut, onHidden } = options;
  const address = new URL(options.frame, location.href);
  let { invite = null } = options;
  const mounted = new AbortController();
  const { signal } = mounted;
  const host = document.createElement("thisone-widget");
  host.setAttribute(IGNORE_ATTRIBUTE, "");
  // Not for the shortcuts of the site, or for its menus that close on a click next to them.
  for (const type of ["pointerdown", "mousedown", "touchstart", "click", "keydown", "keyup"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }
  const shadow = host.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  shadow.adoptedStyleSheets = [sheet];

  const frame = document.createElement("iframe");
  frame.title = "Comments";
  frame.allow = "clipboard-write";
  frame.src = address.href;
  let port: MessagePort | null = null;
  const send = (message: ToFrame) => port?.postMessage(message);

  const dock = createDock();
  const store = createStore<ShellState>({
    status: null,
    isBySite: false,
    frameHeight: 0,
    isListOpen: storedList.get() !== null,
    hasPins: storedPins.get() !== "off",
    dock: dock.get(),
  });
  dock.onChange = () => store.set({ dock: dock.get() });

  const highlight = createHighlight();
  /** Where the highlighted part of the page is right now. Null when nothing is highlighted. */
  let locate: (() => Rect) | null = null;
  const surface = createSurface(dock, () => {
    const { status } = store.get();
    if (!locate || (status?.view !== "composer" && status?.view !== "thread")) return null;
    const target = locate();
    // Next to a part that fills the window there is no room, but next to its pin there is.
    const isHigh = target.height > innerHeight / 2;
    return (isHigh && status.openId && pins.rectOf(status.openId)) || target;
  });

  const pins = createPins({
    signal,
    onOpen({ id, selectors }) {
      store.set({ isBySite: false });
      show(selectors, false);
      send({ type: "open", id });
    },
  });
  let allPins: Pin[] = [];
  const updatePins = () => {
    const { hasPins, status } = store.get();
    // While someone selects, a pin would be in the way.
    const isShown = hasPins && (status?.view === "dock" || status?.view === "thread");
    pins.set(isShown ? allPins : [], status?.openId ?? null);
  };
  let before = store.get();
  store.subscribe(() => {
    const { status, hasPins, isListOpen } = store.get();
    if (hasPins !== before.hasPins) storedPins.set(hasPins ? null : "off");
    if (isListOpen !== before.isListOpen) storedList.set(isListOpen ? "open" : null);
    if (hasPins !== before.hasPins || status !== before.status) updatePins();
    before = store.get();
  });

  const root = createRoot(shadow.appendChild(document.createElement("div")));
  shadow.prepend(pins.container, ...highlight.elements);
  const remove = () => {
    mounted.abort();
    port?.close();
    root.unmount();
    host.remove();
  };
  const onWrite = () => send({ type: "write" });
  root.render(
    <Shell
      store={store}
      surface={surface}
      frame={frame}
      onComment={() => {
        store.set({ isBySite: false });
        send({ type: "start", bySite: false });
      }}
      onWrite={onWrite}
      onHide={() => {
        remove();
        onHidden?.();
      }}
    />,
  );

  const receive = ({ data }: MessageEvent<ToPage>) => {
    switch (data.type) {
      case "select":
        void start();
        break;
      case "cancel":
        selecting?.abort();
        clear();
        break;
      case "status": {
        const { type, ...status } = data;
        const previous = store.get().status?.view;
        if (status.view === "dock" && (previous === "composer" || previous === "thread")) clear();
        store.set({ status });
        if (previous === undefined && proposed) send({ type: "start", bySite: true });
        break;
      }
      case "sent":
        // So people see their comment arrive.
        store.set({ isListOpen: true });
        break;
      case "height":
        store.set({ frameHeight: data.height });
        break;
      case "pins":
        allPins = data.pins;
        updatePins();
        break;
      case "show":
        show(data.selectors, data.scroll);
        break;
      case "signed-out":
        remove();
        onSignedOut?.();
    }
  };

  addEventListener(
    "message",
    (event) => {
      if (event.source !== frame.contentWindow || event.origin !== address.origin || event.data !== READY) return;
      const channel = new MessageChannel();
      port = channel.port1;
      port.onmessage = receive;
      const hello: Hello = { type: "thisone:hello", url: location.href, invite };
      invite = null;
      frame.contentWindow?.postMessage(hello, address.origin, [channel.port2]);
    },
    { signal },
  );

  // Sites change their address without a page load, and there is no event for that everywhere.
  let url = location.href;
  const timer = setInterval(() => {
    if (url === location.href) return;
    url = location.href;
    send({ type: "url", url });
  }, 500);
  signal.addEventListener("abort", () => clearInterval(timer));

  let aimed: Target | null = null;
  const select = pageSource({
    commit,
    highlight: (target) => {
      aimed = target ?? aimed;
      highlight.aim(target);
    },
  });
  let selecting: AbortController | null = null;
  /** What the site wants a comment about. */
  let proposed: Element | null = null;
  const start = async () => {
    selecting?.abort();
    clear();
    aimed = null;
    const { signal } = (selecting = new AbortController());
    const element = proposed;
    proposed = null;
    highlight.setCalm(element !== null);
    if (element) aimed = { rect: element.getBoundingClientRect(), dragging: false, getElements: () => [element] };
    const selection = element
      ? describeSelection({ elements: [element], area: null }, commit)
      : await select(signal);
    // The iframe stopped this one itself, and may already have started another.
    if (signal.aborted) return;
    if (!selection) return send({ type: "cancelled" });
    locate = follow(selection.rect, aimed);
    highlight.mark(selection.rect, "locked", element ? getComputedStyle(element).borderRadius : undefined);
    send({ type: "selected", rect: selection.rect });
    forward(selection, send);
  };

  /** What a comment is about can change while people look at it. */
  const resizes = new ResizeObserver(() => onMove());
  signal.addEventListener("abort", () => resizes.disconnect());

  const clear = () => {
    locate = null;
    resizes.disconnect();
    highlight.clear();
  };

  const show = (selectors: string[] | null, scroll: boolean) => {
    const elements = findAll(selectors ?? []);
    const [first] = elements;
    if (!first) return clear();
    if (scroll) first.scrollIntoView({ block: "center", behavior: "smooth" });
    highlight.setCalm(false);
    locate = () => around(elements);
    resizes.disconnect();
    for (const element of elements) resizes.observe(element);
    highlight.mark(locate(), "show", elements.length === 1 ? getComputedStyle(first).borderRadius : "4px");
  };

  let moving = 0;
  const onMove = () => {
    if (!locate) return;
    cancelAnimationFrame(moving);
    moving = requestAnimationFrame(() => {
      if (!locate) return;
      highlight.follow(locate());
      surface.place(false);
    });
  };
  addEventListener("scroll", onMove, { passive: true, capture: true, signal });
  addEventListener(
    "resize",
    () => {
      onMove();
      dock.onChange();
      surface.place(false);
    },
    { signal },
  );
  // The iframe listens too, but only one of the two has the focus.
  addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && store.get().status?.view === "thread") send({ type: "open", id: null });
    },
    { capture: true, signal },
  );

  document.documentElement.append(host);

  return {
    compose(element) {
      const { status } = store.get();
      if (status && status.view !== "dock") return;
      proposed = element;
      store.set({ isBySite: true });
      // Otherwise it starts as soon as the iframe is ready.
      if (status) send({ type: "start", bySite: true });
    },
    draft: (body) => send({ type: "draft", body }),
    close() {
      proposed = null;
      store.set({ isListOpen: false });
      send({ type: "stop" });
    },
  };
}

function forward(selection: PageSelection, send: (message: ToFrame) => void) {
  selection.context.then(
    (context) => send({ type: "context", context }),
    () => send({ type: "failed", what: "context" }),
  );
  selection.screenshot.then(
    (image) => send({ type: "screenshot", image }),
    () => send({ type: "failed", what: "screenshot" }),
  );
}

/** Where the selection is after the page has scrolled or changed. */
function follow(rect: Rect, target: Target | null): () => Rect {
  const element = target?.dragging ? null : target?.getElements()[0];
  if (element) return () => (element.isConnected ? around([element]) : rect);
  const { scrollX, scrollY } = window;
  return () => ({ ...rect, x: rect.x + scrollX - window.scrollX, y: rect.y + scrollY - window.scrollY });
}
