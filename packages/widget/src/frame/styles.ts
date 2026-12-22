import { CONTROLS, THEME } from "../theme.js";

export const STYLES = `
* { box-sizing: border-box; }
/* The iframe is only see-through while its color scheme is the same as in the page. */
:root { color-scheme: light; background: transparent; ${THEME} scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
body { margin: 0; color: var(--paper); font: 500 14px/1.45 system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
#root { color-scheme: dark; }
p, ul { margin: 0; padding: 0; }
::selection { background: var(--accent); color: var(--ink); }
${CONTROLS}
.view { animation: appear .32s .05s ease-out backwards; }
@keyframes appear { from { opacity: 0; filter: blur(8px); } }

/* --- Buttons --- */

.small { height: 32px; padding: 0 13px; font-size: 13px; }
.primary[data-pending], .primary[data-sending] {
  background: linear-gradient(100deg, var(--accent) 35%, oklch(0.87 0.12 65) 50%, var(--accent) 65%) 0 / 300%;
  animation: sweep 1.3s linear infinite;
}
@keyframes sweep { from { background-position: 100%; } to { background-position: 0; } }

/* --- New comment --- */

.composer { padding: 8px; }
.shot {
  position: relative; height: 132px; overflow: hidden; border-radius: 18px; background: var(--raised);
}
.shot-image { width: 100%; height: 100%; transition: filter .3s, opacity .3s; }
/* The screenshot develops like a photo. */
.shot-image[data-ready] { animation: develop .8s ease-out; }
@keyframes develop { from { opacity: 0; filter: blur(14px) brightness(1.9) saturate(.2); } }
.shot:has([data-unchecked]) .shot-image { filter: grayscale(1) blur(5px); opacity: .3; }
.shot-toggle {
  position: absolute; left: 8px; bottom: 8px; display: flex; align-items: center; gap: 7px;
  height: 30px; padding: 0 12px 0 7px; border-radius: 15px; background: var(--ink); font-size: 13px;
  font-weight: 600; cursor: pointer;
}
.body {
  display: block; width: 100%; min-height: 68px; max-height: 190px; margin: 0; padding: 14px 10px 8px;
  border: 0; outline: 0; resize: none; background: none; color: inherit; caret-color: var(--accent);
  font: 500 16px/1.45 system-ui, sans-serif; scrollbar-width: thin; scrollbar-color: var(--line) transparent;
}
.body::placeholder { color: var(--quiet); opacity: 1; }
.actions { display: flex; justify-content: flex-end; gap: 4px; }
.composer .error { padding: 0 10px 10px; }
.error { color: var(--bad); }

/* --- Comments --- */

.comments > .error, .empty { padding: 18px 18px 10px; }
.empty { color: var(--quiet); text-wrap: pretty; }
.list { padding: 8px 8px 16px; list-style: none; }
.thread { padding: 8px; list-style: none; }
.thread .comment { animation: none; background: none; }
.comment {
  position: relative; display: grid; grid-template-columns: 20px 1fr; gap: 11px; padding: 12px 40px 7px 12px;
  border-radius: 18px; transition: background .15s;
  animation: settle .5s var(--glide);
}
@keyframes settle { from { opacity: 0; translate: 0 -10px; } }
.comment:hover, .comment:focus-within { background: var(--raised); }
.comment-main { min-width: 0; }
.comment-body, .reply { white-space: pre-wrap; overflow-wrap: anywhere; }
.meta { margin-top: 1px; color: var(--quiet); font-size: 13px; }
.comment[data-status="dismissed"] .comment-body { color: var(--quiet); text-decoration: line-through; }
.reply { margin-top: 10px; animation: settle .5s var(--glide); }
.by { display: block; color: var(--quiet); font-size: 13px; }
.reply[data-agent] .by { color: var(--accent); }
.reply-form {
  display: grid; grid-template-columns: 1fr auto; align-items: end; margin-top: 10px; border-radius: 16px;
  background: var(--ink); box-shadow: inset 0 0 0 1px var(--line); transition: box-shadow .15s;
}
.reply-form:focus-within { box-shadow: inset 0 0 0 1.5px var(--accent); }
.reply-form .error { grid-column: 1 / -1; padding: 0 12px 9px; font-size: 13px; }
.reply-body {
  display: block; width: 100%; min-height: 36px; max-height: 130px; margin: 0; padding: 8px 4px 8px 12px; border: 0;
  outline: 0; resize: none; background: none; color: inherit; caret-color: var(--accent);
  font: 500 14px/20px system-ui, sans-serif; scrollbar-width: none;
}
.reply-body::placeholder { color: var(--quiet); opacity: 1; }
.reply-send {
  display: grid; place-items: center; width: 28px; height: 28px; margin: 4px; border-radius: 14px;
  background: var(--accent); color: var(--ink); transition: background .15s, scale .15s;
}
.reply-form:has(:placeholder-shown) .reply-send { background: var(--raised); color: var(--quiet); }
.reply-send:active { scale: .92; }
.reply-send svg { width: 16px; height: 16px; }
/* iOS zooms in on a field with smaller text. */
@media (hover: none) { .reply-body { font-size: 16px; } }
/* As high as .decide, so the comments below stay in place when one is approved. */
.tools { display: flex; flex-wrap: wrap; gap: 0 14px; margin: 6px -32px 0 0; }
.tools .error { width: 100%; }
.tool {
  display: inline-flex; align-items: center; gap: 5px; height: 32px; color: var(--quiet); font-size: 13px;
  font-weight: 600; white-space: nowrap; transition: color .15s;
}
.tool:hover { color: var(--paper); }
.tool[data-pending] { opacity: .5; }
.tool svg { width: 14px; height: 14px; stroke-width: 2.4; }
.decide { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 6px; }
.decide .error { width: 100%; }
.locate {
  position: absolute; top: 8px; right: 8px; display: grid; place-items: center; width: 32px; height: 32px;
  border-radius: 16px; color: var(--quiet); opacity: 0; transition: opacity .15s, color .15s;
}
.comment:hover .locate, .locate:focus-visible, .close { opacity: 1; }
/* It stays when a long thread scrolls. */
.close { position: fixed; top: 16px; right: 16px; }
.locate:hover { color: var(--accent); }
@media (hover: none) { .locate { opacity: 1; } }

.status {
  position: relative; display: grid; place-items: center; width: 18px; height: 18px; margin-top: 1px;
  border-radius: 50%; color: var(--ink); box-shadow: inset 0 0 0 2px var(--tone);
}
.status svg { width: 12px; height: 12px; stroke-width: 3.5; animation: pop .45s var(--glide); }
@keyframes pop { from { scale: 0; } }
.status:is([data-status="pending"], [data-status="asked"]) { --tone: var(--wait); }
.status[data-status="open"] { --tone: var(--quiet); }
.status[data-status="picked_up"] {
  --tone: color-mix(in oklab, var(--accent) 30%, transparent);
}
.status[data-status="picked_up"]::after {
  content: ""; position: absolute; inset: 0; border: 2px solid transparent; border-top-color: var(--accent);
  border-radius: 50%; animation: turn .9s linear infinite;
}
@keyframes turn { to { rotate: 1turn; } }
.status:is([data-status="pending"], [data-status="asked"])::after {
  content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--tone);
}
.status[data-status="resolved"] { background: var(--done); box-shadow: none; }
.status[data-status="dismissed"] { background: var(--quiet); box-shadow: none; }

.notice { display: grid; justify-items: end; gap: 8px; padding: 18px 8px 8px 18px; }
.notice p { justify-self: start; padding-right: 10px; }

@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after { animation: none !important; transition: none !important; }
}
`;
