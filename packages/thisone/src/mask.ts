/** Put this attribute on anything that must never leave the page. */
export const MASK_ATTRIBUTE = "data-thisone-mask";

const VALUELESS_INPUTS = new Set([
  "button",
  "checkbox",
  "color",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** True for elements whose content is hidden from screenshots and context. */
export function isMasked(element: Element): boolean {
  if (element.hasAttribute(MASK_ATTRIBUTE)) return true;
  if (element instanceof HTMLTextAreaElement) return element.value !== "";
  if (element instanceof HTMLSelectElement) return element.value !== "";
  if (element instanceof HTMLInputElement) {
    return element.value !== "" && !VALUELESS_INPUTS.has(element.type);
  }
  return element instanceof HTMLElement && element.isContentEditable;
}

/** Every masked element under `root`, including those in open shadow roots. */
export function findMasked(root: ParentNode): Element[] {
  const found: Element[] = [];
  for (const element of root.querySelectorAll("*")) {
    if (isMasked(element)) found.push(element);
    if (element.shadowRoot) found.push(...findMasked(element.shadowRoot));
  }
  return found;
}
