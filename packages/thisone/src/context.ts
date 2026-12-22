import type { ElementContext } from "@appulse/thisone-protocol";
import { getElementContext, getElementSelector } from "react-grab/primitives";
import { MASK_ATTRIBUTE, isMasked } from "./mask.js";
import { toExactSelector } from "./selector.js";

/** Source lookups can fetch source maps, so a slow one must not hold up the comment. */
const REACT_CONTEXT_TIMEOUT_MS = 3000;

/** Collects what an agent needs to find `element` in the code. Works without React too. */
export async function getContext(element: Element): Promise<ElementContext> {
  const rect = element.getBoundingClientRect();
  const { html, text } = readContent(element);
  const react = await getReactContext(element);

  return {
    tag: element.tagName.toLowerCase(),
    selector: clip(toExactSelector(element, react?.selector ?? getElementSelector(element)), 2000),
    text,
    html,
    styles: react?.styles ? clip(react.styles, 4000) : null,
    componentName: react?.componentName ? clip(react.componentName, 500) : null,
    source: react?.filePath
      ? { file: clip(react.filePath, 2000), line: react.lineNumber, column: react.columnNumber }
      : null,
    stack: (react?.stack ?? []).slice(0, 30).map((frame) => ({
      functionName: frame.functionName ? clip(frame.functionName, 500) : null,
      fileName: frame.fileName ? clip(frame.fileName, 2000) : null,
      lineNumber: frame.lineNumber ?? null,
      columnNumber: frame.columnNumber ?? null,
    })),
    rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
  };
}

async function getReactContext(element: Element) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      getElementContext(element),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), REACT_CONTEXT_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Reads the element's markup and text from a copy with masked content taken out. */
function readContent(element: Element): { html: string; text: string } {
  const copy = element.cloneNode(true) as Element;
  const originals = [element, ...element.querySelectorAll("*")];
  const copies = [copy, ...copy.querySelectorAll("*")];

  // A masked ancestor masks everything in it.
  const insideMask = element.closest(`[${MASK_ATTRIBUTE}]`) !== null;
  copies.forEach((node, index) => {
    const original = originals[index];
    if (insideMask || (original && isMasked(original))) node.textContent = "[masked]";
    // Covers hidden inputs too, which often hold CSRF tokens.
    if (node.hasAttribute("value")) node.setAttribute("value", "[masked]");
  });
  for (const node of copy.querySelectorAll("script, style, noscript")) node.remove();

  return {
    html: clip(copy.outerHTML, 4000),
    text: clip((copy.textContent ?? "").replace(/\s+/g, " ").trim(), 1000),
  };
}

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}
