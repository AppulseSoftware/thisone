import { createThisone, type Transport } from "@appulse/thisone";
import { Thisone } from "@appulse/thisone-react";
import { createRoot } from "react-dom/client";
import { App } from "./app.js";
import { connectToPage, type PageConnection } from "./page-connection.js";
import { STYLES } from "./styles.js";

export interface FrameOptions {
  /** Where the comments go. */
  transport: Transport;
  /** How often to look for changes in the comments. */
  refreshMs?: number;
}

/** Fills the iframe of the ready-made widget. Call it in the page that `mountWidget` gets as `frame`. */
export async function mountFrame(options: FrameOptions): Promise<void> {
  renderApp(await openFrame(), options);
}

/** Gets the iframe ready to show something, once the page around it answers. */
export async function openFrame() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  document.adoptedStyleSheets = [sheet];
  const page = await connectToPage();
  return { page, root: createRoot(document.getElementById("root") ?? document.body) };
}

export function renderApp(
  { page, root }: { page: PageConnection; root: ReturnType<typeof createRoot> },
  { transport, refreshMs }: FrameOptions,
) {
  const thisone = createThisone({ transport, source: page.source, getUrl: page.getUrl, refreshMs });
  root.render(
    <Thisone.Root controller={thisone}>
      <App page={page} />
    </Thisone.Root>,
  );
}
