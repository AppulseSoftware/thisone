import { join, resolve } from "node:path";
import { type Plugin, type ResolvedConfig, searchForWorkspaceRoot, type ViteDevServer } from "vite";
import { type Agent, claude } from "./agents.js";
import { startLocalServer } from "./server.js";

export { type Agent, type AgentRun, type CliOptions, claude, codex, grok } from "./agents.js";

export interface ThisoneOptions {
  /** Who works on the comments: `claude()`, `codex()`, `grok()` or your own. Default: `claude()`. */
  agent?: Agent;
  /** Directory the agent works in. Default: the root of the workspace, or else of the project. */
  cwd?: string;
}

const VIRTUAL_ID = "virtual:thisone";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

/**
 * Lets you comment on the site in `vite dev`. Every comment starts an agent thread in this project,
 * and replies continue it. Does nothing in a build.
 */
export default function thisone({ agent = claude(), cwd }: ThisoneOptions = {}): Plugin {
  let config: ResolvedConfig;
  let url: string | null = null;

  return {
    name: "thisone",
    configResolved(resolved) {
      config = resolved;
    },
    async configureServer(server) {
      if (process.env.VITEST) return;
      const { root, logger } = config;
      current.set(root, server);
      ({ url } = await getServer(root, () =>
        startLocalServer({
          agent,
          cwd: cwd ? resolve(root, cwd) : searchForWorkspaceRoot(root),
          directory: join(root, "node_modules/.thisone"),
          ancestors: getAncestors(config),
          getFiles: () => [...(current.get(root)?.environments.client.moduleGraph.fileToModulesMap.keys() ?? [])],
          log: (message) => logger.info(`[thisone] ${message}`, { timestamp: true }),
        }),
      ));
    },
    transformIndexHtml() {
      if (!url) return;
      // First, so it sees React start.
      const attrs = { src: `${url}/thisone.js`, "data-local": true, defer: true };
      return [{ tag: "script", attrs, injectTo: "head-prepend" }];
    },
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_ID) return;
      if (!url) return "";
      return `if (typeof document !== "undefined") {
        const script = document.createElement("script");
        script.src = ${JSON.stringify(`${url}/thisone.js`)};
        script.dataset.local = "";
        document.head.append(script);
      }`;
    },
  };
}

/**
 * Vite calls the plugin again when its config changes, while agents may be at work. So there is one
 * server for each project, for as long as the process runs.
 */
const servers = new Map<string, ReturnType<typeof startLocalServer>>();
const current = new Map<string, ViteDevServer>();
function getServer(root: string, start: () => ReturnType<typeof startLocalServer>) {
  const server = servers.get(root) ?? start();
  servers.set(root, server);
  return server;
}

/** This machine, and the other names the dev server answers to. */
function getAncestors({ server }: ResolvedConfig): string[] {
  const { allowedHosts } = server;
  const others = Array.isArray(allowedHosts) ? allowedHosts : [];
  // Vite writes a domain with its subdomains as .example.com.
  const names = others.flatMap((name) => (name.startsWith(".") ? [name.slice(1), `*${name}`] : [name]));
  return ["localhost", "*.localhost", "127.0.0.1", ...names].flatMap((name) => [
    `http://${name}:*`,
    `https://${name}:*`,
  ]);
}
