# Deployed apps

You host a small server on Cloudflare. People you invite can comment in your web app or website, and the
comments go to the agent session on your machine. Your machine opens the connection, so there is no tunnel and no
open port.

```
app       thisone.js (loader) → bar, pins and screenshot on the page, comments and session in an iframe
             │ HTTPS, session of the reviewer
Worker    one Durable Object (SQLite) · screenshots in R2
             │ WebSocket, opened by your machine
local     thisone mcp → Claude Code      thisone codex → Codex
```

## 1. Host the server

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/AppulseSoftware/thisone/tree/main/deploy)

The button copies [`deploy`](../deploy) to a repository of yours, and creates the Worker, the Durable
Object and the R2 bucket in your Cloudflare account. It asks for a setup code. Make one that nobody can
guess, and keep it for step 2:

```bash
openssl rand -base64 32
```

Your repository only holds the settings. To update the server, raise the version of
`@appulse/thisone-server` in it.

You can also deploy from a copy of the Thisone repository:

```bash
pnpm install && pnpm build
cd packages/server
pnpm exec wrangler r2 bucket create thisone-screenshots
pnpm exec wrangler secret put THISONE_SETUP_CODE      # paste your setup code
pnpm exec wrangler deploy
```

To try it on your own machine instead:

```bash
cp packages/server/.dev.vars.example packages/server/.dev.vars   # holds a setup code
pnpm dev:server                                                  # http://localhost:8790
```

## 2. Log in your machine

```bash
npm install -g @appulse/thisone-cli
thisone login https://your-worker.example.com     # asks for the setup code, which works once
thisone project acme https://example.com          # the sites that may show the widget
```

To add another machine, run `thisone login-code` on one that is logged in, and use that code with
`thisone login` on the other.

## 3. Add the script to your app

```html
<script src="https://your-worker.example.com/thisone.js" data-project="acme" data-commit="COMMIT_SHA" defer></script>
```

Put it before the app's other scripts. Otherwise the widget cannot tell where in the bundle a
component is.

- Visitors only load this file, which is less than 1 kB compressed. The widget loads for people who opened an invite.
- `data-commit` is optional. It tells the agent which version of the code the comment is about.
- Add `data-thisone-mask` to elements that must never appear in a screenshot or in the page data. Form
  fields that are filled in are always masked.
- A strict Content Security Policy has to allow the server's address for scripts and frames. One that
  forbids inline styles reports a refused style, which the widget does without.

## 4. Invite people

```bash
thisone invite "Your name" --owner
thisone invite "Anna"
```

This prints a link that works once, within 7 days. Whoever opens it stays signed in for 90 days, in
that browser.

| Role | Comments and replies |
|---|---|
| reviewer (default) | Wait until an owner approves them |
| `--trusted` | Go straight to the agent |
| `--owner` | Same, and approves those of others |

Everyone in a project sees its comments and can mark them as done.

## 5. Connect your agent

### Claude Code

Add the server to `.mcp.json` in your project:

```json
{
  "mcpServers": {
    "thisone": { "command": "thisone", "args": ["mcp"] }
  }
}
```

Then start Claude Code like this, so that comments arrive in the session by themselves:

```bash
claude --dangerously-load-development-channels server:thisone
```

Channels are a research preview of Claude Code. The flag lets a channel that is not on Anthropic's
allowlist push messages into your session, and Claude Code asks you to confirm it. Without the flag,
ask Claude to call `wait_for_comment`. That also works in other agents that support MCP.

### Codex

Comments are queued in a session that you already have:

```bash
thisone codex --thread <session id>
```

### Which session gets a comment

Every connected session hears about a new comment, and the first to pick it up has it. Replies go to
that same session while it is connected. After that, they go to every session again, with the
conversation so far.

This is different from [`vite dev`](vite.md), where every comment gets its own thread.

## Source maps

In production, a component's position is a position in the bundle. With source maps the agent gets the
real file and line.

- **Private maps.** Build the deployed commit on your machine with maps, for example with Vite's
  `build.sourcemap: "hidden"`, and set `THISONE_SOURCE_MAPS` to the output directory. Do not deploy the
  `.map` files. The names of your bundles need a content hash, so a map of another build is never used
  by mistake.
- **Public maps.** There is nothing to set up, but anyone can read your source.

Without either, the agent gets the selector, text, HTML, styles and commit. This is tested with Vite,
and not yet with webpack or Next.js.

With Claude Code, set the variable in `.mcp.json`:

```json
{ "command": "thisone", "args": ["mcp"], "env": { "THISONE_SOURCE_MAPS": "dist" } }
```
