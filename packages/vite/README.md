# @appulse/thisone-vite

Part of [Thisone](https://appulse.software/thisone/): point at something in your web app or website, say
what should change, and a coding agent does it.

Comment on your app in `vite dev`, and a coding agent on your machine makes the change. Every comment
becomes a thread of its own, in Claude Code, Codex or Grok Build.

```bash
npm install -D @appulse/thisone-vite
```

```ts
// vite.config.ts
import thisone from "@appulse/thisone-vite";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [thisone()] });
```

Start your app, press **Comment**, click something, and say what should change. The agent changes the
files of your project without asking first.

[Documentation](https://appulse.software/thisone/docs/vite/)

MIT, by [Appulse Software](https://appulse.software).
