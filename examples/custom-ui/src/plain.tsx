import { createThisone, pageSource } from "@appulse/thisone";
import { Thisone, useThisone } from "@appulse/thisone-react";
import { ThisonePopover } from "@appulse/thisone-react/popover";
import { createRoot } from "react-dom/client";
import { memoryTransport } from "./transport.js";

const thisone = createThisone({ transport: memoryTransport(), source: pageSource() });

/** The least you need. Every part takes `className`, `style` and `render`. */
function App() {
  return (
    <Thisone.Root controller={thisone}>
      <h1>Invoices</h1>
      <p className="invoice">Halden Bakery, due in 14 days</p>
      <Thisone.Trigger>Leave a comment</Thisone.Trigger>
      <ThisonePopover aria-label="New comment" sideOffset={8}>
        <Thisone.Composer>
          <Thisone.Body aria-label="Comment" />
          <label>
            <Thisone.ScreenshotToggle>
              <Thisone.ScreenshotIndicator>✓</Thisone.ScreenshotIndicator>
            </Thisone.ScreenshotToggle>
            Send screenshot
          </label>
          <Thisone.ErrorMessage />
          <Thisone.Cancel>Cancel</Thisone.Cancel>
          <Thisone.Submit>Send</Thisone.Submit>
        </Thisone.Composer>
      </ThisonePopover>
      <CommentList />
    </Thisone.Root>
  );
}

function CommentList() {
  const { comments } = useThisone();
  return comments.map((comment) => (
    <p key={comment.id} className="comment">
      {comment.hasScreenshot ? "With screenshot" : "Text only"}: {comment.body}
    </p>
  ));
}

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
