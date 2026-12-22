# @appulse/thisone-react

Part of [Thisone](https://appulse.software/thisone/): point at something in your web app or website, say
what should change, and a coding agent does it.

Unstyled React parts for commenting on a web app or website, to use with your own components and your
own design. Built on [UI SDK](https://ui-sdk.dev). Needs React 19.

```bash
npm install @appulse/thisone @appulse/thisone-react
```

```tsx
import { createThisone, pageSource } from "@appulse/thisone";
import { Thisone } from "@appulse/thisone-react";
import { ThisonePopover } from "@appulse/thisone-react/popover";

const thisone = createThisone({ transport: myTransport, source: pageSource() });

<Thisone.Root controller={thisone}>
  <Thisone.Trigger>Leave a comment</Thisone.Trigger>
  <ThisonePopover aria-label="New comment">
    <Thisone.Composer>
      <Thisone.Body aria-label="Comment" />
      <Thisone.Submit>Send</Thisone.Submit>
    </Thisone.Composer>
  </ThisonePopover>
</Thisone.Root>;
```

[Documentation](https://appulse.software/thisone/docs/custom-ui/)

MIT, by [Appulse Software](https://appulse.software).
