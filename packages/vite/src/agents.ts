import { type ChildProcess, spawn } from "node:child_process";
import { createInterface } from "node:readline";

export interface AgentRun {
  prompt: string;
  /** The thread to continue. Null starts a new one. */
  threadId: string | null;
  /** Short name for a new thread. */
  title: string;
  /** Directory the agent works in. */
  cwd: string;
  /** Call this as soon as the id of a new thread is known, so it is not lost when the run is cut off. */
  onThread: (id: string) => void;
}

/** Works on comments. Implement this to use another agent. */
export interface Agent {
  /** Shown next to its replies. */
  name: string;
  /** Resolves to the agent's last message when its turn is over. */
  run(run: AgentRun): Promise<string>;
  /** Command that opens a thread in a terminal. */
  resumeCommand?(threadId: string): string;
}

export interface CliOptions {
  /** Added to every run, for example `["--model", "opus"]`. */
  args?: string[];
}

/** Claude Code. It edits files without asking. Commands it needs have to be allowed in its settings. */
export function claude({ args = [] }: CliOptions = {}): Agent {
  return {
    name: "Claude",
    async run({ prompt, threadId, title, cwd, onThread }) {
      let answer: { result?: string; is_error?: boolean } = {};
      const output = ["--output-format", "stream-json", "--verbose"];
      const thread = threadId ? ["--resume", threadId] : ["--name", title];
      await runCli("claude", ["-p", ...output, "--permission-mode", "acceptEdits", ...thread, ...args], {
        cwd,
        input: prompt,
        onEvent(event) {
          if (event.type === "system" && event.subtype === "init") onThread(String(event.session_id));
          if (event.type === "result") answer = event;
        },
        getError: () => (answer.is_error ? answer.result : undefined),
      });
      return answer.result ?? "";
    },
    resumeCommand: (id) => `claude --resume ${id}`,
  };
}

/** Codex. It edits files and runs commands in a sandbox that cannot write outside the project. */
export function codex({ args = [] }: CliOptions = {}): Agent {
  return {
    name: "Codex",
    async run({ prompt, threadId, cwd, onThread }) {
      let message = "";
      let error: string | undefined;
      // `exec resume` does not have --sandbox.
      const options = ["--json", "-c", 'sandbox_mode="workspace-write"', ...args];
      const command = threadId ? ["exec", "resume", ...options, threadId, "-"] : ["exec", ...options, "-"];
      await runCli("codex", command, {
        cwd,
        input: prompt,
        onEvent(event) {
          if (event.type === "thread.started") onThread(String(event.thread_id));
          if (event.type === "item.completed" && event.item?.type === "agent_message") message = event.item.text;
          if (event.type === "turn.failed") error = event.error?.message;
        },
        getError: () => error,
      });
      return message;
    },
    resumeCommand: (id) => `codex resume ${id}`,
  };
}

/** Grok Build. It edits files without asking. Allow more with `args: ["--allow", "Bash(npm test)"]`. */
export function grok({ args = [] }: CliOptions = {}): Agent {
  return {
    name: "Grok",
    async run({ prompt, threadId, cwd, onThread }) {
      const allowed = ["--allow", "Read", "--allow", "Grep", "--allow", "Edit", "--allow", "Write"];
      const thread = threadId ? ["--resume", threadId] : [];
      // It does not read a prompt from stdin.
      const options = [`--single=${prompt}`, "--output-format", "json", "--no-auto-update"];
      const output = await runCli("grok", [...options, ...allowed, ...thread, ...args], {
        cwd,
        getError: (output) => {
          const answer = parse(output);
          return answer?.type === "error" ? answer.message : undefined;
        },
      });
      const answer = parse(output);
      if (answer?.sessionId) onThread(answer.sessionId);
      return answer?.text ?? "";
    },
    resumeCommand: (id) => `grok --resume ${id}`,
  };
}

/** Every agent has its own. */
type Event = Record<string, any>;

const running = new Set<ChildProcess>();
// Ctrl+C reaches the agents by itself, but other ways to stop the dev server do not.
process.on("exit", () => {
  for (const child of running) child.kill();
});

interface CliRun {
  cwd: string;
  input?: string;
  /** Gets every line that is a JSON object. */
  onEvent?: (event: Event) => void;
  /** What the agent itself says went wrong. */
  getError: (output: string) => string | undefined;
}

/** Resolves to what the command printed. Rejects with a reason a person can act on. */
function runCli(command: string, args: string[], { cwd, input, onEvent, getError }: CliRun): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd });
    running.add(child);
    let output = "";
    let errors = "";
    createInterface(child.stdout).on("line", (line) => {
      output += `${line}\n`;
      const event = parse(line);
      if (event) onEvent?.(event);
    });
    child.stderr.on("data", (data) => (errors = (errors + data).slice(-1000)));
    child.stdin.on("error", () => {
      // It stopped before it read everything. Its exit code says why.
    });
    child.stdin.end(input);

    child.on("error", (error: NodeJS.ErrnoException) => {
      running.delete(child);
      const isMissing = error.code === "ENOENT";
      reject(isMissing ? new Error(`\`${command}\` is not installed, or not on the PATH`) : error);
    });
    child.on("close", (code, signal) => {
      running.delete(child);
      const error = getError(output);
      if (code === 0 && !error) resolve(output);
      else reject(new Error(error || errors.trim() || `\`${command}\` stopped with ${signal ?? `code ${code}`}`));
    });
  });
}

function parse(text: string): Event | null {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}
