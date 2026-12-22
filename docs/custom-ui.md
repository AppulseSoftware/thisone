# Your own design

The ready-made widget is one user of the packages below. You can build your own, with your own
components and your own [backend](backends.md). To only change the backend,
[keep the widget](backends.md#keep-the-ready-made-widget).

## React

`@appulse/thisone-react` has parts with behaviour and no styles. It needs React 19.

```tsx
import { createThisone, pageSource } from "@appulse/thisone";
import { Thisone } from "@appulse/thisone-react";
import { ThisonePopover } from "@appulse/thisone-react/popover";

// Once, outside of rendering.
const thisone = createThisone({ transport: myTransport, source: pageSource() });

<Thisone.Root controller={thisone}>
  <Thisone.Trigger>Leave a comment</Thisone.Trigger>
  <ThisonePopover aria-label="New comment">
    <Thisone.Composer>
      <Thisone.Screenshot />
      <Thisone.Body aria-label="Comment" />
      <Thisone.ErrorMessage />
      <Thisone.Cancel>Cancel</Thisone.Cancel>
      <Thisone.Submit>Send</Thisone.Submit>
    </Thisone.Composer>
  </ThisonePopover>
</Thisone.Root>;
```

Every part takes `className`, `style` and `render`. With `render`, the behaviour goes on a component of
your own library:

```tsx
<Thisone.Trigger render={<Button colorPalette="teal" />}>Leave a comment</Thisone.Trigger>
```

| Part | |
|---|---|
| `Root` | Gives the other parts access to `thisone`, and keeps the comments up to date. |
| `Trigger` | Button that starts selecting. |
| `Composer` | The form. Only there once something is selected. |
| `Body` | The text field. Grows with the text. Command or Control and Enter sends it. |
| `Screenshot` | Shows the selection and some of the page around it. |
| `ScreenshotToggle`, `ScreenshotIndicator` | Checkbox to leave the screenshot out, and its mark. Without them it is always sent. |
| `Submit`, `Cancel` | Buttons of the form. |
| `ErrorMessage` | Why the comment was not sent. Only there when something went wrong. |

`Trigger`, `Composer`, `Submit` and `Cancel` do what they say without any code of yours. `Trigger`,
`Composer` and `Submit` have a `data-phase` attribute for styling.

`ThisonePopover` is a [UI SDK](https://ui-sdk.dev) popover next to the selection. To use the popover of
another library, give it the `anchor` from `useThisone()`. Floating UI, Base UI and Radix take it as a
virtual element. For Ark UI and Chakra: `getAnchorRect: () => anchor.getBoundingClientRect()`.

### `useThisone()`

| | |
|---|---|
| `phase` | `idle`, `selecting`, `composing` or `sending` |
| `rect`, `anchor` | The selection, in the viewport |
| `screenshot` | The image and its size. Null until it is ready |
| `error` | Why the comment was not sent |
| `comments`, `commentsError` | Comments on this page, oldest first |
| `start()`, `cancel()` | Start or stop |
| `submit(body, { screenshot })` | Resolves to true when it was sent |
| `reply(id, body)` | Answers the agent |
| `resolve(id)` | Marks a comment as done |
| `review(id, "approve" \| "dismiss")` | Decides on a waiting comment |
| `refresh()` | Loads the comments again |

`reply`, `resolve` and `review` are null when the backend does not have them, or when this person may
not use them. Hide the button in that case.

[`examples/custom-ui`](../examples/custom-ui) has all of this in Chakra UI (`main.tsx`) and without
styles (`plain.tsx`). Run it with `pnpm dev`.

## Without React

`createThisone` returns the same things as an object, with `getState()` and `subscribe(listener)`.
Call `connect()` to keep the comments up to date. It returns a function that stops that.

```ts
const thisone = createThisone({
  transport,
  source: pageSource({ commit: "abc1234" }),
  refreshMs: 4000, // how often to look for changes in the comments
});
```

## Only the primitives

```ts
import { getContext, IGNORE_ATTRIBUTE, isIgnored, select, takeScreenshot } from "@appulse/thisone";

const selection = await select({ ignore: isIgnored }); // null after Escape
if (selection) {
  const [element] = selection.elements;
  const context = await getContext(element); // selector, text, HTML, styles, component, file and line
  const image = await takeScreenshot({ exclude: isIgnored }); // a PNG
}
```

- Put `IGNORE_ATTRIBUTE` on your own UI, so it cannot be selected and is not in screenshots.
- `select({ highlight })` and `pageSource({ highlight })` call you with what is about to be selected, so
  you can draw it yourself. Without it there is a plain outline, in the color `--thisone-accent`.
- `data-thisone-mask` hides the content of an element in screenshots and in the context.
