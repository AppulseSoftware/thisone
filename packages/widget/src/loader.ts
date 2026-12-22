import { remembered } from "./storage.js";

/**
 * The script a site adds. Visitors get only this file: it loads the widget for people who opened an
 * invite link, such as https://example.com/#thisone=INVITE. The Vite plugin adds `data-local`, which
 * needs no invite, because its server only answers this machine.
 */

/** At the end of an address, this brings back a hidden widget. */
const SHOW_HASH = "#thisone";

/** The invite in the address, which is removed so it does not end up in copied links. */
function takeInvite(): string | null {
  const invite = location.hash.match(/^#thisone=([^&]+)$/)?.[1];
  if (!invite) return null;
  history.replaceState(history.state, "", location.pathname + location.search);
  return decodeURIComponent(invite);
}

/**
 * Remembers that this browser opened an invite. This is no secret: it only decides whether the
 * widget loads. The session is in the iframe, where the site cannot read it.
 */
const joined = remembered("localStorage", "thisone");
/** Whether someone hid the widget. The browser forgets this when the tab is closed. */
const hidden = remembered("sessionStorage", "thisone-hidden");

/**
 * React reports to this hook when it starts. Without it, the widget cannot tell where in the bundle
 * a component is. This only works when this script runs before the site's own.
 */
function installReactHook() {
  const name = "__REACT_DEVTOOLS_GLOBAL_HOOK__";
  if (name in window) return;
  const renderers = new Map<number, unknown>();
  const ignore = () => {};
  const hook = {
    renderers,
    supportsFiber: true,
    supportsFlight: true,
    checkDCE: ignore,
    inject(renderer: unknown) {
      const id = renderers.size + 1;
      renderers.set(id, renderer);
      return id;
    },
    onCommitFiberRoot: ignore,
    onCommitFiberUnmount: ignore,
    onPostCommitFiberRoot: ignore,
  };
  Object.assign(window, { [name]: hook });
}

const script = document.currentScript as HTMLScriptElement | null;
const isLocal = script?.dataset.local !== undefined;
const project = isLocal ? "local" : script?.dataset.project;
const invite = takeInvite();
if (invite) joined.set("1");

if (script && !project) {
  console.error("[thisone] The script tag has no data-project");
} else if (script && project && (isLocal || invite || joined.get() !== null)) {
  installReactHook();
  const server = new URL(script.src).origin;
  const { commit = null } = script.dataset;
  const waitForReturn = () => {
    const onHashChange = () => {
      if (location.hash !== SHOW_HASH) return;
      removeEventListener("hashchange", onHashChange);
      hidden.set(null);
      load(null);
    };
    addEventListener("hashchange", onHashChange);
  };
  const load = (invite: string | null) =>
    import(`${server}/widget.js`)
      .then((widget: typeof import("./page.js")) =>
        widget.mountWidget({
          frame: `${server}/frame?project=${encodeURIComponent(project)}`,
          commit,
          invite,
          onSignedOut: () => joined.set(null),
          onHidden: () => {
            hidden.set("1");
            waitForReturn();
          },
        }),
      )
      .catch((error: unknown) => console.error("[thisone] The widget could not load", error));

  if (invite || location.hash === SHOW_HASH) hidden.set(null);
  if (hidden.get() !== null) waitForReturn();
  else void load(invite);
}
