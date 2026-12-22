import { Button } from "@ui-sdk/react/button";
import { ChevronDown, MessageCircle, Scan } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Status } from "../messages.js";
import { EDGE } from "./dock.js";
import { OptionsMenu } from "./options-menu.js";
import type { Store } from "./state.js";
import type { createSurface } from "./surface.js";
import { useDrag } from "./use-drag.js";

const WIDTH = 328;
const BAR_HEIGHT = 52;
/** The page stays visible next to a long list. */
const MAX_LIST_HEIGHT = 430;

export interface ShellProps {
  store: Store;
  surface: ReturnType<typeof createSurface>;
  /** Has the comments and the form. */
  frame: HTMLIFrameElement;
  onComment: () => void;
  /** The form for a new comment is there, so people can type right away. */
  onWrite: () => void;
  onHide: () => void;
}

/** What is around the iframe. There are no comments in here, because scripts of the site can read it. */
export function Shell({ store, surface, frame, onComment, onWrite, onHide }: ShellProps) {
  const { status, isBySite, frameHeight, isListOpen, dock } = useSyncExternalStore(store.subscribe, store.get);
  const capsule = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const fit = useCallback(() => {
    if (status && capsule.current && content.current) surface.fit(capsule.current, content.current);
  }, [surface, status]);
  useLayoutEffect(fit);
  useLayoutEffect(() => {
    if (!content.current) return;
    const observer = new ResizeObserver(fit);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [fit]);

  const view = status?.view;
  const hasFrame = view === "dock" ? isListOpen : view !== undefined && view !== "hint";
  const maxHeight =
    view === "dock" ? Math.min(MAX_LIST_HEIGHT, dock.room - BAR_HEIGHT) : innerHeight - 2 * EDGE;
  const height = Math.max(0, Math.min(frameHeight, maxHeight));
  useLayoutEffect(() => {
    const width = Math.min(WIDTH, innerWidth - 2 * EDGE);
    Object.assign(frame.style, { width: `${width}px`, height: `${height}px` });
  });
  useLayoutEffect(() => {
    if ((view !== "composer" && view !== "thread") || isBySite) return;
    frame.focus();
    if (view === "composer") onWrite();
  }, [frame, view, isBySite, onWrite]);
  const slot = useCallback((element: HTMLElement | null) => {
    if (element && frame.parentNode !== element) element.append(frame);
  }, [frame]);

  return (
    <div
      ref={capsule}
      className="capsule"
      data-view={view}
      data-x={dock.x}
      data-y={dock.y}
      style={status ? undefined : { visibility: "hidden" }}
    >
      <div ref={content} className="content">
        <div className="dock">
          <div
            ref={slot}
            className="slot"
            data-hidden={hasFrame ? undefined : ""}
            data-cut={frameHeight > height ? "" : undefined}
          />
          {status && view === "dock" && (
            <Bar store={store} status={status} surface={surface} onComment={onComment} onHide={onHide} />
          )}
          {view === "hint" && (
            <p className="hint" role="status">
              <Scan aria-hidden />
              Click an element or drag an area
              <kbd>esc</kbd>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Bar({ store, status, surface, onComment, onHide }: Omit<ShellProps, "frame" | "onWrite"> & { status: Status }) {
  const { isListOpen, hasPins, dock } = useSyncExternalStore(store.subscribe, store.get);
  const { count, busy } = status;
  const [isMenuOpen, setMenuOpen] = useState(false);
  // The list closes while dragging, because it can open to the other side afterwards.
  const reopen = useRef(false);
  const drag = useDrag({
    onStart: () => {
      setMenuOpen(false);
      reopen.current = isListOpen;
      store.set({ isListOpen: false });
    },
    onMove: surface.drag,
    onEnd: () => {
      surface.drop();
      if (reopen.current) store.set({ isListOpen: true });
    },
  });
  return (
    <div className="bar" {...drag}>
      <Button
        className="toggle"
        aria-label={`Comments (${count})`}
        aria-expanded={isListOpen}
        onClick={() => store.set({ isListOpen: !isListOpen })}
      >
        <span className="bubble" data-busy={busy ?? undefined}>
          <MessageCircle aria-hidden />
        </span>
        <span className="count">{count}</span>
        <ChevronDown aria-hidden className="chevron" />
      </Button>
      <OptionsMenu
        isOpen={isMenuOpen}
        setOpen={setMenuOpen}
        side={dock.y === "bottom" ? "top" : "bottom"}
        hasPins={hasPins}
        togglePins={(hasPins) => store.set({ hasPins })}
        hide={onHide}
      />
      <Button className="primary" onClick={onComment}>
        <Scan aria-hidden />
        Comment
      </Button>
    </div>
  );
}
