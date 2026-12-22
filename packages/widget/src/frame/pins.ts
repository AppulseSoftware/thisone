import type { Comment } from "@appulse/thisone";
import type { Pin } from "../messages.js";
import { STATUS_LABELS } from "./comments.js";

/** Pins for the comments that are not finished, and for the one that is open. */
export function toPins(comments: Comment[], openId: string | null): Pin[] {
  return comments
    .filter(({ id, status }) => id === openId || (status !== "resolved" && status !== "dismissed"))
    .map(({ id, author, status, area, elements }) => ({
      id,
      initial: author.toUpperCase()[0] ?? "?",
      label: `Comment: ${STATUS_LABELS[status]}`,
      status,
      selectors: elements.map((element) => element.selector),
      at: area ? cornerOf(area, elements) : { x: 1, y: 0 },
    }));
}

/** The top right corner of the dragged area, within what is in it. The page can have another size now. */
function cornerOf(area: NonNullable<Comment["area"]>, elements: Comment["elements"]): Pin["at"] {
  const left = Math.min(...elements.map(({ rect }) => rect.x));
  const top = Math.min(...elements.map(({ rect }) => rect.y));
  const right = Math.max(...elements.map(({ rect }) => rect.x + rect.width));
  const bottom = Math.max(...elements.map(({ rect }) => rect.y + rect.height));
  const part = (value: number, start: number, end: number) =>
    end > start ? Math.max(0, Math.min((value - start) / (end - start), 1)) : 0;
  return { x: part(area.x + area.width, left, right), y: part(area.y, top, bottom) };
}
