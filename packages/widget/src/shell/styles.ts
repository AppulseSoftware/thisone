import { HIGHLIGHT_STYLES } from "../highlight.js";
import { PIN_STYLES } from "../pins.js";
import { CONTROLS, THEME } from "../theme.js";

/** The surface goes to its size and place in this time. */
const GLIDE = "460ms var(--glide)";

export const STYLES = `
:host { all: initial; ${THEME} }
* { box-sizing: border-box; }
${HIGHLIGHT_STYLES}
${PIN_STYLES}
${CONTROLS}

/* --- The surface --- */

.capsule, .menu {
  color-scheme: dark; background: var(--ink); color: var(--paper);
  font: 500 14px/1.45 system-ui, sans-serif; -webkit-font-smoothing: antialiased;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / .09), inset 0 1px 0 rgb(255 255 255 / .1),
    0 2px 5px rgb(15 10 25 / .28), 0 8px 18px rgb(15 10 25 / .26);
}
.capsule {
  position: fixed; z-index: 2147483647; overflow: clip; border-radius: 26px;
  transition: width ${GLIDE}, height ${GLIDE};
  animation: arrive .5s var(--glide);
}
.capsule[data-glide] { transition: width ${GLIDE}, height ${GLIDE}, translate ${GLIDE}; }
/* Clicks while selecting are for the page. */
.capsule[data-view="hint"] { pointer-events: none; }
@keyframes arrive { from { opacity: 0; transform: translateY(14px) scale(.92); } }
.content { position: absolute; width: max-content; }
/* Both grow away from the corner that stays in place. */
[data-x="left"] > .content { left: 0; }
[data-x="right"] > .content { right: 0; }
[data-y="top"] > .content { top: 0; }
[data-y="bottom"] > .content { bottom: 0; }

/* The iframe never leaves the page, because it would load again. */
.slot { transition: opacity .2s; }
/* As in the iframe, because it is not see-through otherwise. */
.slot iframe { display: block; border: 0; background: transparent; color-scheme: light; }
/* A drag of the bar starts with moves over the iframe, which would keep them. */
.dock:has(.bar:active) iframe { pointer-events: none; }
.slot[data-hidden] {
  position: absolute; opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .14s, visibility 0s .14s;
}
[data-x="left"] .slot { left: 0; }
[data-x="right"] .slot { right: 0; }
[data-y="top"] .slot { top: 52px; }
[data-y="bottom"] .slot { bottom: 52px; }
/* There is more below. */
.slot[data-cut] { mask-image: linear-gradient(#000 calc(100% - 22px), transparent); }

/* --- The bar --- */

.dock { display: flex; flex-direction: column; }
[data-y="top"] .dock { flex-direction: column-reverse; }
.bar {
  display: flex; justify-content: space-between; align-items: center; gap: 4px; padding: 6px;
  cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none;
}
.bar[data-dragging], .bar[data-dragging] * { cursor: grabbing; }
.toggle {
  display: flex; align-items: center; gap: 7px; height: 40px; padding: 0 10px 0 13px; border-radius: 20px;
  font-weight: 650; font-variant-numeric: tabular-nums; transition: background .15s;
}
.toggle:hover { background: var(--raised); }
.chevron { width: 15px; height: 15px; color: var(--quiet); rotate: 180deg; transition: rotate .3s var(--glide); }
[aria-expanded="true"] > .chevron, [data-y="top"] .chevron { rotate: 0deg; }
[data-y="top"] [aria-expanded="true"] > .chevron { rotate: 180deg; }
.bubble { position: relative; }
.bubble[data-busy]::after {
  content: ""; position: absolute; top: -3px; right: -3px; width: 9px; height: 9px; border-radius: 50%;
  background: var(--accent); border: 2px solid var(--ink); animation: breathe 1.4s ease-in-out infinite;
}
.bubble[data-busy="asked"]::after { background: var(--wait); animation: none; }
@keyframes breathe { 50% { opacity: .35; } }


.hint {
  margin: 0; display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 16px; font-weight: 600; white-space: nowrap; }
.hint > svg { color: var(--accent); animation: focus 1.6s var(--glide) infinite alternate; }
@keyframes focus { to { scale: .74; } }
kbd {
  padding: 2px 7px; border-radius: 6px; background: var(--raised); color: var(--quiet);
  font: 600 12px/1.4 system-ui, sans-serif;
}
@media (hover: none) { kbd { display: none; } }

/* --- Options --- */

.options {
  display: grid; place-items: center; width: 36px; height: 40px; margin-right: auto; border-radius: 20px;
  color: var(--quiet); transition: background .15s, color .15s;
}
.options:hover, .options[data-open] { background: var(--raised); color: var(--paper); }
.menu {
  width: 264px; margin: 0; padding: 8px; border: 0; border-radius: 26px; outline: 0; overflow: clip;
  transition: opacity .16s, scale .3s var(--glide); transform-origin: var(--transform-origin, center);
}
.menu:is([data-starting-style], [data-ending-style]) { opacity: 0; scale: .94; }
.option {
  display: flex; align-items: center; gap: 11px; min-height: 44px; padding: 8px 12px; border-radius: 18px;
  font-weight: 600; cursor: pointer; outline: 0;
}
.option[data-highlighted] { background: var(--raised); }
.option > svg { color: var(--quiet); }
.option small { display: block; color: var(--quiet); font-size: 13px; font-weight: 500; }

@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after { animation: none !important; transition: none !important; }
}
`;
