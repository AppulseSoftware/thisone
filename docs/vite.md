# Local development with Vite

The plugin adds the widget to your site in `vite dev`. Every comment starts a new agent thread in your
project. When you reply on the page, that same thread continues. There is no server to host, no invite
and no login.

```ts
// vite.config.ts
import thisone from "@appulse/thisone-vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [thisone()],
});
```

It needs Vite 6 or later (tested with Vite 8), Node 22.13 or later, and the command of your agent on the
`PATH`. It adds nothing to a build.

## What happens with a comment

1. You click an element or drag an area, and write what should change.
2. The plugin starts your agent with the comment, a screenshot and what it knows about the element. In
   React that includes the file and line.
3. The agent edits your files, and Vite updates the page.
4. The agent's last message appears under your comment, which is now resolved. If the agent asks a
   question instead, the comment says **Needs your reply**.

Agents take turns: one comment at a time, because they all work on the same files. If you reply while
the agent is working, it gets the reply as soon as its turn is over. Agents are told to leave their
changes uncommitted.

**Terminal** copies a command that opens the thread in your terminal, such as
`cd ~/my-site && claude --resume <id>`. Do this when the agent is not working on that comment.

## Options

```ts
thisone({
  agent: claude(),
  cwd: "../..",
});
```

| Option | Default | |
|---|---|---|
| `agent` | `claude()` | Who works on the comments. |
| `cwd` | Root of the workspace, or else of the project | Directory the agent works in. A path relative to Vite's `root`. |

## Agents

```ts
import thisone, { claude, codex, grok } from "@appulse/thisone-vite";

thisone({ agent: codex() });
thisone({ agent: claude({ args: ["--model", "opus"] }) });
```

| | Runs | May do without asking |
|---|---|---|
| `claude()` | `claude -p`, then `claude -p --resume` | Edit files in the project. Commands only if your Claude Code settings allow them. |
| `codex()` | `codex exec`, then `codex exec resume` | Edit files and run commands, in a sandbox that cannot write outside the project. |
| `grok()` | `grok --single`, then the same with `--resume` | Read and edit files. |

Nobody can answer a permission prompt here, so an agent does without what it is not allowed to do, and
says so. `args` are added to every run, which is how you give it more room:

```ts
claude({ args: ["--allowedTools", "Bash(pnpm test *)"] });
```

`claude()` and `codex()` are tested with the real agents. `grok()` follows the
[documentation of Grok Build](https://docs.x.ai/build/cli/headless-scripting) and has not been run yet.

Codex only starts in a Git repository. To use it elsewhere: `codex({ args: ["--skip-git-repo-check"] })`.

### Another agent

An agent is an object with a name and a `run` function:

```ts
import type { Agent } from "@appulse/thisone-vite";

const myAgent: Agent = {
  name: "Mine",
  async run({ prompt, threadId, title, cwd, onThread }) {
    const thread = threadId ?? (await createThread({ title, cwd }));
    onThread(thread);
    return sendAndWait(thread, prompt); // the last message, as plain text
  },
  resumeCommand: (threadId) => `my-agent open ${threadId}`, // optional
};
```

- `threadId` is null for a new comment. Otherwise continue that thread.
- Call `onThread` as soon as you have an id, so it is not lost when the run is cut off.
- Start the message with `Question:` when the agent needs an answer.
- Throw an error when it fails. Its message is shown under the comment.

It does not have to be a command: `run` can also call the API of an agent that runs elsewhere. That
agent then needs its own way to change your files.

## Sites without an index.html

Frameworks that render on the server often have no `index.html` for the plugin to change. Import the
widget in code that runs in the browser:

```ts
import "virtual:thisone";
```

In a build this module is empty. For TypeScript, add `"@appulse/thisone-vite/client"` to `types`
in your `tsconfig.json`.

## Where comments are kept

In `node_modules/.thisone`, next to your Vite config's `root`. Delete that directory to start over.

When the dev server stops, so do its agents. Their comments then say so, and continue when you reply.
They do not start again by themselves.

## Good to know

- The widget only works on the machine that runs Vite. With `--host`, other devices see your site
  without it.
- The site has to be on `localhost`, or on a name in Vite's `server.allowedHosts`.
- If your site sends a Content Security Policy in development, it has to allow `http://127.0.0.1:*`
  for scripts and frames.
