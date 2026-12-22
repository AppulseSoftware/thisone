import { httpTransport } from "@appulse/thisone";
import { openFrame, renderApp } from "./mount.js";
import { openSession } from "./session.js";
import { View } from "./view.js";

const frame = await openFrame();
const { page, root } = frame;
const project = new URLSearchParams(location.search).get("project") ?? "";

try {
  const session = await openSession(project, page.invite);
  if (session) {
    const transport = httpTransport({
      url: location.origin,
      token: session.token,
      canReview: session.role === "owner",
    });
    // On the reviewer's own machine this costs nothing, and they are watching the agent work.
    renderApp(frame, { transport, refreshMs: session.isLocal ? 1000 : undefined });
  } else {
    page.send({ type: "signed-out" });
  }
} catch (error) {
  page.send({ type: "status", view: "notice", openId: null, count: 0, busy: null });
  root.render(
    <View name="notice" page={page}>
      <div role="alert" className="notice">
        <p>{error instanceof Error ? error.message : String(error)}</p>
        <button type="button" className="ghost" onClick={() => page.send({ type: "signed-out" })}>
          Close
        </button>
      </div>
    </View>,
  );
}
