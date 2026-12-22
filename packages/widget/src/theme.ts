/** What the two halves of the widget share: what is on the page, and what is in the iframe. */
export const THEME = `
  --ink: oklch(0.2 0.012 290);
  --raised: oklch(0.27 0.014 290);
  --line: oklch(0.34 0.014 290);
  --paper: oklch(0.97 0.004 290);
  --quiet: oklch(0.75 0.014 290);
  --accent: oklch(0.73 0.19 45);
  --wait: oklch(0.84 0.15 85);
  --done: oklch(0.82 0.17 155);
  --bad: oklch(0.78 0.13 18);
  --glide: cubic-bezier(.16, 1, .3, 1);
`;
/** Buttons and checkboxes, which both halves have. */
export const CONTROLS = `
button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; }
svg { display: block; width: 18px; height: 18px; stroke-width: 2; flex: none; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.primary, .ghost {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  height: 40px; padding: 0 16px; border-radius: 20px; font-weight: 650; white-space: nowrap;
  transition: background .15s, color .15s, scale .15s;
}
.primary { background: var(--accent); color: var(--ink); }
.primary:hover { background: oklch(0.79 0.17 52); }
.ghost { color: var(--quiet); }
.ghost:hover { background: var(--raised); color: var(--paper); }
.primary:active, .ghost:active { scale: .96; }
[data-disabled], [data-pending] { cursor: default; }
.checkbox {
  display: grid; place-items: center; width: 18px; height: 18px; border-radius: 9px; flex: none;
  box-shadow: inset 0 0 0 1.5px var(--quiet); transition: background .15s, box-shadow .15s;
}
:is(.checkbox[data-checked], [data-checked] > .checkbox) { background: var(--accent); box-shadow: none; color: var(--ink); }
.indicator { transition: scale .2s var(--glide), opacity .15s; }
.indicator:is([data-starting-style], [data-ending-style]) { scale: .3; opacity: 0; }
.indicator svg { width: 13px; height: 13px; stroke-width: 3.5; }
`;
