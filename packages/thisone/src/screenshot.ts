import type { Rect } from "@appulse/thisone-protocol";
import { snapdom } from "@zumer/snapdom";
import { findMasked, isMasked } from "./mask.js";

export interface ScreenshotOptions {
  /** Outlined in the image, so the reader can see what was selected. In viewport CSS pixels. */
  highlight?: Rect;
  /** Elements to leave out, such as your own toolbar. */
  exclude?: (element: Element) => boolean;
}

/**
 * Renders the visible part of the page to a PNG, without a permission prompt. Filled-in form
 * fields, `data-thisone-mask` elements and iframes are never rendered; grey boxes show where the
 * masked ones are. The browser does not let scripts read some cross-origin images, so those can be
 * missing.
 */
export async function takeScreenshot(options: ScreenshotOptions = {}): Promise<Blob> {
  const { highlight, exclude } = options;
  // Measured before rendering, which can take long enough for the page to move.
  const masked = findMasked(document).map((element) => element.getBoundingClientRect());
  const width = window.innerWidth;

  const rendered = await snapdom(document.documentElement, {
    clip: "viewport",
    dpr: Math.min(window.devicePixelRatio, 2),
    backgroundColor: "#ffffff",
    // Covering masked elements afterwards would not be enough: the rendering can differ from the
    // page by a few pixels.
    exclude: ["iframe", isMasked, (element) => exclude?.(element) ?? false],
    excludeMode: "hide",
  });
  const canvas = await rendered.toCanvas();
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the screenshot");

  const scale = canvas.width / width;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.fillStyle = "#6b7280";
  for (const rect of masked) context.fillRect(rect.x, rect.y, rect.width, rect.height);
  if (highlight) {
    context.strokeStyle = "#e11d48";
    context.lineWidth = 3;
    context.strokeRect(
      highlight.x - 2,
      highlight.y - 2,
      highlight.width + 4,
      highlight.height + 4,
    );
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The screenshot could not be encoded"))),
      "image/png",
    );
  });
}
