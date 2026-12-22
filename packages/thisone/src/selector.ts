/**
 * React Grab can settle for something around the element, such as a group with a label. This goes on
 * from there, so the selector finds the element itself.
 */
export function toExactSelector(element: Element, selector: string): string {
  // A selector of the page does not reach into a shadow root.
  if (element.getRootNode() !== document) return selector;
  const found = query(selector);
  if (found === element) return selector;

  const start = found?.contains(element) ? found : document.documentElement;
  const steps: string[] = [];
  for (let step: Element | null = element; step && step !== start; step = step.parentElement) {
    const { localName } = step;
    const alike = [...(step.parentElement?.children ?? [])].filter((child) => child.localName === localName);
    const name = CSS.escape(localName);
    steps.unshift(alike.length > 1 ? `${name}:nth-of-type(${alike.indexOf(step) + 1})` : name);
  }
  return [start === found ? selector : "html", ...steps].join(" > ");
}

function query(selector: string): Element | null {
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}
