#!/usr/bin/env node
import { hostname } from "node:os";
import { parseArgs } from "node:util";
import type { Comment, Role } from "@appulse/thisone-protocol";
import { AdminClient, ThisoneClient, login, messageOf } from "./client.js";
import { runCodex } from "./codex.js";
import { checkServerUrl, loadLogin, saveLogin } from "./config.js";
import { runMcp } from "./mcp.js";
import { createPrompt } from "./prompt.js";
import { readSecret } from "./secret.js";

const HELP = `Receive website comments in a local agent session.

Set up
  thisone login <server url>             Log in this machine with a setup code or login code
  thisone login-code                     Create a code to log in another machine
  thisone project <id> <site url>...     Create a project, or change its sites
  thisone invite <name> [--trusted | --owner]
                                         Create an invite link that works once
Agents
  thisone mcp                            MCP server for Claude Code (started by Claude, not by you)
  thisone codex --thread <id>            Queue comments in an existing Codex session

Comments
  thisone list                           Show comments that are not finished
  thisone show <id>                      Show one comment and save its screenshot
  thisone approve <id>                   Let a waiting comment through to the agent
  thisone dismiss <id>                   Drop a waiting comment
  thisone reply <id> <text>              Answer the reviewer
  thisone resolve <id> [text]            Mark a comment as done
  thisone release <id>                   Make a picked up comment available again

Access
  thisone people                         Show who was invited
  thisone role <person id> <reviewer | trusted | owner>
  thisone remove <person id>             End someone's access
  thisone machines                       Show logged in machines
  thisone logout <machine id>            Log out a machine

--trusted: comments go straight to the agent. --owner: same, and may approve those of others.
Without either, comments wait until you approve them.

With several projects, choose one with --project or THISONE_PROJECT. Set THISONE_SOURCE_MAPS to the
directory of a local build with source maps to get files and lines when the site keeps its maps
private.`;

const sourceMaps = process.env.THISONE_SOURCE_MAPS || undefined;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    thread: { type: "string" },
    project: { type: "string" },
    trusted: { type: "boolean" },
    owner: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});
const [command, first, ...rest] = positionals;

function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Missing ${name}. Run thisone --help`);
  return value;
}
const commentId = () => required(first, "comment id");
const admin = async () => new AdminClient(await loadLogin());

async function findProject(): Promise<string> {
  const chosen = values.project || process.env.THISONE_PROJECT;
  if (chosen) return chosen;
  const projects = await (await admin()).projects();
  const [only, ...others] = projects;
  if (!only) throw new Error("There are no projects yet. Run: thisone project <id> <site url>");
  if (others.length > 0) {
    throw new Error(`Choose a project with --project: ${projects.map(({ id }) => id).join(", ")}`);
  }
  return only.id;
}
const createClient = async () =>
  new ThisoneClient({ ...(await loadLogin()), project: await findProject() });

const commands: Record<string, () => Promise<unknown>> = {
  async login() {
    const url = checkServerUrl(required(first, "server url"));
    const code = await readSecret("Setup code or login code: ");
    await saveLogin({ url, token: await login(url, code, hostname().slice(0, 80)) });
    console.log(`Logged in to ${url}`);
  },
  async "login-code"() {
    const code = await (await admin()).loginCode();
    console.log(`${code}\n\nRun \`thisone login\` on the other machine within 10 minutes.`);
  },
  async project() {
    const { url } = await loadLogin();
    const project = await (await admin()).saveProject({ id: required(first, "project id"), origins: rest });
    console.log(
      `Saved ${project.id} for ${project.origins.join(", ")}\n\n` +
        "Add this to the site, before its other scripts:\n" +
        `<script src="${url}/thisone.js" data-project="${project.id}" defer></script>`,
    );
  },
  async invite() {
    if (values.owner && values.trusted) throw new Error("Use --trusted or --owner, not both");
    const role: Role = values.owner ? "owner" : values.trusted ? "trusted" : "reviewer";
    const client = await admin();
    const id = await findProject();
    const project = (await client.projects()).find((candidate) => candidate.id === id);
    const invite = await client.invite({ project: id, name: required(first, "name"), role });
    console.log(
      `${project?.origins[0]}/#thisone=${invite}\n\nThe link works once, within 7 days.` +
        (role === "reviewer" ? " Their comments wait for your approval." : ""),
    );
  },
  mcp: async () => runMcp(await createClient(), { sourceMaps }),
  async codex() {
    const stop = new AbortController();
    process.once("SIGINT", () => stop.abort());
    const thread = required(values.thread, "--thread");
    await runCodex(await createClient(), { thread, sourceMaps, signal: stop.signal });
  },
  async list() {
    const done: Comment["status"][] = ["resolved", "dismissed"];
    for (const comment of await (await createClient()).list()) {
      if (done.includes(comment.status)) continue;
      const text = comment.body.split("\n")[0];
      console.log(`${comment.id}  ${comment.status}  ${comment.author}  ${comment.page.url}  ${text}`);
    }
  },
  async show() {
    const client = await createClient();
    console.log(await createPrompt(client, await client.get(commentId()), sourceMaps));
  },
  approve: async () => (await createClient()).review(commentId(), "approve"),
  dismiss: async () => (await createClient()).review(commentId(), "dismiss"),
  reply: async () => (await createClient()).reply(commentId(), required(rest.join(" "), "text")),
  async resolve() {
    const client = await createClient();
    if (rest.length > 0) await client.reply(commentId(), rest.join(" "));
    await client.resolve(commentId());
  },
  release: async () => (await createClient()).release(commentId()),
  async people() {
    for (const { id, project, name, role, joined } of await (await admin()).people()) {
      console.log(`${id}  ${project}  ${role}  ${name}${joined ? "" : "  (invite not opened)"}`);
    }
  },
  role: async () =>
    (await admin()).setRole(required(first, "person id"), required(rest[0], "role") as Role),
  remove: async () => (await admin()).removePerson(required(first, "person id")),
  async machines() {
    for (const { id, name, createdAt } of await (await admin()).machines()) {
      console.log(`${id}  ${createdAt}  ${name}`);
    }
  },
  logout: async () => (await admin()).removeMachine(required(first, "machine id")),
};

async function main() {
  if (values.help || !command) return console.log(HELP);
  const run = Object.hasOwn(commands, command) ? commands[command] : undefined;
  if (!run) throw new Error(`Unknown command: ${command}. Run thisone --help`);
  await run();
}

main().catch((error: unknown) => {
  console.error(messageOf(error));
  process.exitCode = 1;
});
