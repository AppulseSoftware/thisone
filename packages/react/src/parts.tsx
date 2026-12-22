import { IGNORE_ATTRIBUTE } from "@appulse/thisone";
import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { mergeProps, type PartProps, renderElement } from "@ui-sdk/react/primitive";
import { Textarea } from "@ui-sdk/react/textarea";
import { type ComponentProps, type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useThisone } from "./context.js";

/** Starts selecting. `data-phase` says what is going on. */
export function Trigger(props: ComponentProps<typeof Button>) {
  const { phase, start } = useThisone();
  const own = {
    disabled: phase !== "idle",
    "data-phase": phase,
    [IGNORE_ATTRIBUTE]: "",
    onClick: () => void start(),
  };
  return <Button {...mergeProps(own, props)} />;
}

/**
 * The form for a new comment. It is only there once something is selected. It reads two fields by
 * name, so any library's inputs work: `body`, and optionally the checkbox `screenshot`.
 */
export function Composer({ render, ...props }: PartProps<"form">) {
  const { phase, submit, cancel } = useThisone();
  if (phase !== "composing" && phase !== "sending") return null;
  const own = {
    "data-phase": phase,
    [IGNORE_ATTRIBUTE]: "",
    onSubmit: (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const hasToggle = form.elements.namedItem("screenshot") !== null;
      void submit(String(data.get("body") ?? ""), { screenshot: !hasToggle || data.has("screenshot") });
    },
    onKeyDown: (event: KeyboardEvent<HTMLFormElement>) => {
      // Keeps the site's own keyboard shortcuts from firing while someone types.
      event.stopPropagation();
      if (event.key === "Escape") cancel();
    },
  };
  return renderElement("form", mergeProps(own, props), render);
}

/** The text of the comment. Grows with it, and sends on Command or Control+Enter. Give it a label. */
export function Body(props: ComponentProps<typeof Textarea>) {
  return (
    <Textarea name="body" required maxLength={10_000} autoFocus autoResize submitShortcut="mod+enter" {...props} />
  );
}

/** Shows the selection in the screenshot, with some of the page around it. Empty until it is ready. */
export function Screenshot({ render, ...props }: PartProps<"svg">) {
  const { rect, screenshot } = useThisone();
  const image = screenshot?.image;
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!image) return;
    const created = URL.createObjectURL(image);
    setUrl(created);
    return () => {
      setUrl(undefined);
      URL.revokeObjectURL(created);
    };
  }, [image]);

  const isReady = Boolean(screenshot && rect && url);
  const own = {
    role: "img",
    "aria-label": "Screenshot of the selection",
    "data-ready": isReady ? "" : undefined,
    // What does not fit the selection's proportions shows the page next to it.
    style: { overflow: "visible" },
    ...(rect && { viewBox: viewBoxAround(rect) }),
    children: screenshot && url && <image href={url} width={screenshot.width} height={screenshot.height} />,
  };
  return renderElement("svg", mergeProps(own, props), render);
}

const PREVIEW_MARGIN = 20;
/** Keeps a small selection from filling the preview, which would make it hard to recognize. */
const MIN_PREVIEW = { width: 260, height: 90 };

function viewBoxAround({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  const shownWidth = Math.max(width + 2 * PREVIEW_MARGIN, MIN_PREVIEW.width);
  const shownHeight = Math.max(height + 2 * PREVIEW_MARGIN, MIN_PREVIEW.height);
  return [x + width / 2 - shownWidth / 2, y + height / 2 - shownHeight / 2, shownWidth, shownHeight].join(" ");
}

/** Checkbox to leave the screenshot out. Without this part the screenshot is always sent. */
export function ScreenshotToggle(props: ComponentProps<typeof Checkbox>) {
  return <Checkbox name="screenshot" defaultChecked {...props} />;
}

/** Goes in the `ScreenshotToggle`, and is only there while it is on. */
export const ScreenshotIndicator: typeof CheckboxIndicator = CheckboxIndicator;

export function Submit(props: ComponentProps<typeof Button>) {
  const { phase } = useThisone();
  return (
    <Button type="submit" disabled={phase === "sending"} focusableWhenDisabled data-phase={phase} {...props} />
  );
}

export function Cancel(props: ComponentProps<typeof Button>) {
  const { phase, cancel } = useThisone();
  return <Button {...mergeProps({ disabled: phase === "sending", onClick: cancel }, props)} />;
}

/** Why the comment was not sent. Not there when nothing went wrong. */
export function ErrorMessage({ render, ...props }: PartProps<"p">) {
  const { error } = useThisone();
  if (!error) return null;
  return renderElement("p", mergeProps({ role: "alert", children: error }, props), render);
}
