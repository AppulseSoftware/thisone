# Get started

Thisone lets you point at something in your web app or website and say what should change. A coding agent on your
machine, such as Claude Code or Codex, does it. You see its answer next to your comment, and can reply.

There are two ways to use it:

| | [In `vite dev`](vite.md) | [In a deployed app](deployed-apps.md) |
|---|---|---|
| Who comments | You, on your own machine | You and the people you invite |
| Needs | One line in `vite.config` | Your own Cloudflare Worker, and a script tag |
| The agent | A new thread for every comment, started for you | A Claude Code or Codex session you have open |

## Start with Vite

1. Install the plugin:

   ```bash
   npm install -D @appulse/thisone-vite
   ```

2. Add it to your Vite config:

   ```ts
   // vite.config.ts
   import thisone from "@appulse/thisone-vite";
   import { defineConfig } from "vite";

   export default defineConfig({ plugins: [thisone()] });
   ```

3. Start your app as usual. Press **Comment**, click something, and say what should change.

This starts Claude Code, so you need to have it installed and to be logged in. You can also use
[Codex or another agent](vite.md#agents).

The agent changes the files of your project without asking first. Read
[what each agent may do](security.md#in-vite-dev) before you use it on something you care about.

## What the agent gets

- Your comment, and a screenshot of what you selected
- The element's selector, text, HTML and styles
- In React, the component, and the file and line it comes from

Files and lines need React. In other frameworks the agent finds the code with the rest.

## Where to go next

- [Using the widget](widget.md): selecting, pins, replying, and moving it out of the way
- [Deployed apps](deployed-apps.md): let other people comment, without a tunnel
- [Security](security.md): what is protected, and what is up to you
- [Your own design](custom-ui.md): the same parts, unstyled, for your own product
- [Your own backend](backends.md): send comments to the API you already have

## Acknowledgements

Thisone builds on [React Grab](https://github.com/aidenybai/react-grab) by
[Aiden Bai](https://github.com/aidenybai). Its primitives find the element under your pointer, its selector,
and the React component, file and line behind it. Thank you, Aiden!

Something wrong or missing? [Open an issue](https://github.com/AppulseSoftware/thisone/issues).
