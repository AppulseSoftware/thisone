# @appulse/thisone

Part of [Thisone](https://appulse.software/thisone/): point at something in your web app or website, say
what should change, and a coding agent does it.

The headless core: select an element, take a screenshot, collect its context, and send a comment to a
backend of your own.

```bash
npm install @appulse/thisone
```

```ts
import { createThisone, pageSource } from "@appulse/thisone";

const thisone = createThisone({ transport: myTransport, source: pageSource() });
```

[Documentation](https://appulse.software/thisone/docs/custom-ui/)

MIT, by [Appulse Software](https://appulse.software).
