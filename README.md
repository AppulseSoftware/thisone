# Thisone

Point at something in your web app or website, say what should change, and a coding agent on your machine
does it. You see its answer next to your comment, and can reply.

- **Yours to host.** One button puts the server in your own Cloudflare account.
- **For the whole team.** Invite people with a link, and decide which comments reach your agent.
- **Made to build with.** Unstyled React parts, a headless core, and a transport for your own backend.

There are two ways to use it:

| | [In `vite dev`](docs/vite.md) | [In a deployed app](docs/deployed-apps.md) |
|---|---|---|
| Who comments | You, on your own machine | You and the people you invite |
| Needs | One line in `vite.config` | Your own Cloudflare Worker, and a script tag |
| The agent | A new thread for every comment, started for you | A Claude Code or Codex session you have open |

## Try it in `vite dev`

```bash
npm install -D @appulse/thisone-vite
```

```ts
// vite.config.ts
import thisone from "@appulse/thisone-vite";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [thisone()] });
```

Start your app, press **Comment**, click something, and say what should change. This starts Claude Code,
which edits your project. You need to have Claude Code installed and to be logged in.

## Documentation

Also at [appulse.software/thisone/docs](https://appulse.software/thisone/docs/), which is made from these files
by [`site`](site).

- [Local development with Vite](docs/vite.md): threads, choosing an agent, permissions
- [Deployed apps](docs/deployed-apps.md): hosting the server, inviting people, connecting your agent
- [Using the widget](docs/widget.md): selecting, replying, finishing, moving it out of the way
- [Your own design](docs/custom-ui.md): unstyled React parts and the headless core
- [Your own backend](docs/backends.md): the interfaces, the HTTP API and the states of a comment
- [Command line](docs/cli.md): every command and variable
- [Security](docs/security.md): what is protected, and what is up to you

## Used by

- [Trevize](https://trevize.dev), where your whole team builds software with AI agents (coming soon)

Using it too? Open a pull request to add yourself.

## Packages

| Package | |
|---|---|
| `@appulse/thisone-vite` | The Vite plugin, with a small server for `vite dev`. |
| `@appulse/thisone` | Headless: select, take a screenshot, collect context, and `createThisone`, which ties them together. |
| `@appulse/thisone-react` | Unstyled React parts, built on [UI SDK](https://ui-sdk.dev). |
| `@appulse/thisone-server` | Cloudflare Worker for deployed apps. [`deploy`](deploy) puts it in your account. |
| `@appulse/thisone-cli` | Connects Claude Code and Codex to that server, and manages access. |
| `@appulse/thisone-widget` | The ready-made UI. Both servers host it, and it works with [your own backend](docs/backends.md#keep-the-ready-made-widget) too. |
| `@appulse/thisone-protocol` | Schemas shared by all of them. |

Finding the element under the pointer, its selector, and the React component, file and line is done by the
primitives of [React Grab](https://github.com/aidenybai/react-grab).

## Known limits

- Files and lines need React. In other frameworks the agent gets the selector, text, HTML, styles and
  a screenshot.
- Screenshots are drawn from the page's elements, so iframes and some images of other sites are missing.
- A drag over more than 10 separate elements is described by the element around them.
- Tested in Chromium and WebKit. Not tested in Firefox.

## Development

```bash
pnpm install && pnpm build
(cd examples/react-site && pnpm dev)    # http://localhost:5179, a site to try it on
pnpm test                               # unit tests
pnpm test:e2e                           # both ways of using it, and the examples, in Chromium
node e2e/loop.mjs webkit                # deployed apps, in another browser
node e2e/local.mjs webkit               # vite dev, in another browser
node e2e/local.mjs --real=claude        # one small task with a real agent. Also: --real=codex
```

## License

[MIT](LICENSE). Made by [Appulse Software](https://appulse.software).
