import { Thisone, useThisone } from "@appulse/thisone-react";
import { ArrowUp, Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Status } from "../messages.js";
import { Comments, Thread } from "./comments.js";
import type { PageConnection } from "./page-connection.js";
import { toPins } from "./pins.js";
import { View } from "./view.js";

/** Browsers draw an iframe again once it is visible, and ignore a focus before that. */
function focusField() {
  requestAnimationFrame(() => document.querySelector("textarea")?.focus());
}

/** Not over what someone is writing. */
function writeDraft(body: string) {
  const field = document.querySelector<HTMLTextAreaElement>("textarea[name=body]");
  if (!field || field === document.activeElement) return;
  field.value = body;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

/** The part of the default UI with the comments in it. The page has the bar and the surface around it. */
export function App({ page }: { page: PageConnection }) {
  const { phase, comments, start, cancel } = useThisone();
  const [openId, setOpenId] = useState<string | null>(null);
  const [isBySite, setBySite] = useState(false);
  const close = useCallback(() => setOpenId(null), []);
  useEffect(
    () =>
      page.listen((message) => {
        if (message.type === "open") setOpenId(message.id);
        if (message.type === "start") {
          setBySite(message.bySite);
          void start();
        }
        if (message.type === "stop") cancel();
        if (message.type === "draft") writeDraft(message.body);
        if (message.type === "write") focusField();
      }),
    [page, start, cancel],
  );

  const opened = phase === "idle" ? (comments.find((comment) => comment.id === openId) ?? null) : null;
  const view: Status["view"] =
    phase === "selecting" ? "hint" : phase !== "idle" ? "composer" : opened ? "thread" : "dock";
  const count = comments.length;
  const isAsking = comments.some((comment) => comment.status === "asked");
  const isWorking = comments.some((comment) => comment.status === "picked_up");
  const busy = isAsking ? "asked" : isWorking ? "working" : null;
  const shownId = opened?.id ?? null;
  const previousPhase = useRef(phase);
  useEffect(() => {
    if (previousPhase.current === "sending" && phase === "idle") page.send({ type: "sent" });
    previousPhase.current = phase;
  }, [page, phase]);
  // After the height, which `View` sends first, so the page never shows the one with the other.
  useEffect(() => {
    page.send({ type: "status", view, openId: shownId, count, busy });
  }, [page, view, shownId, count, busy]);
  useEffect(() => page.send({ type: "pins", pins: toPins(comments, shownId) }), [page, comments, shownId]);

  if (view === "composer") {
    return (
      <View name="composer" page={page}>
        <Composer autoFocus={!isBySite} />
      </View>
    );
  }
  return (
    <View name={shownId ?? "comments"} page={page}>
      {opened ? <Thread comment={opened} page={page} onClose={close} /> : <Comments page={page} />}
    </View>
  );
}

function Composer({ autoFocus }: { autoFocus: boolean }) {
  const { phase } = useThisone();
  const isSending = phase === "sending";
  return (
    <Thisone.Composer className="composer">
      <div className="shot">
        <Thisone.Screenshot className="shot-image" />
        <label className="shot-toggle">
          <Thisone.ScreenshotToggle className="checkbox">
            <Thisone.ScreenshotIndicator className="indicator">
              <Check aria-hidden />
            </Thisone.ScreenshotIndicator>
          </Thisone.ScreenshotToggle>
          Send screenshot
        </label>
      </div>
      <Thisone.Body
        className="body"
        aria-label="What should change?"
        placeholder="What should change?"
        autoFocus={autoFocus}
      />
      <Thisone.ErrorMessage className="error" />
      <div className="actions">
        <Thisone.Cancel className="ghost">Cancel</Thisone.Cancel>
        <Thisone.Submit className="primary" data-sending={isSending ? "" : undefined}>
          {isSending ? "Sending…" : "Send"}
          <ArrowUp aria-hidden />
        </Thisone.Submit>
      </div>
    </Thisone.Composer>
  );
}
