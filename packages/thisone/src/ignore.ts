/** Put this attribute on your own controls: they cannot be selected and are not in screenshots. */
export const IGNORE_ATTRIBUTE = "data-thisone-ignore";

/** True for elements in an ignored one, also across shadow roots. */
export function isIgnored(element: Element): boolean {
  if (element.closest(`[${IGNORE_ATTRIBUTE}]`)) return true;
  const root = element.getRootNode();
  return root instanceof ShadowRoot && isIgnored(root.host);
}
