// Turns ../docs/*.md, which has to read well on GitHub, into pages for Nimbus.
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SOURCE = new URL("../../docs/", import.meta.url);
const PAGES = new URL("../src/content/docs/", import.meta.url);
const REPOSITORY = "https://github.com/AppulseSoftware/thisone";

/** Every page, in the order of the sidebar. The title is the heading, unless there is one here. */
const PAGE_LIST = [
  {
    file: "README.md",
    slug: "index",
    label: "Get started",
    title: "Get started with Thisone",
    description: "Point at something in your web app or website, say what should change, and Claude Code or Codex does it.",
  },
  {
    file: "vite.md",
    description: "Add Thisone to a Vite project. Every comment on the page starts its own Claude Code, Codex or Grok thread.",
  },
  {
    file: "widget.md",
    description: "Select elements or areas, follow comments with pins on the page, reply to the agent, and finish.",
  },
  {
    file: "deployed-apps.md",
    description: "Deploy Thisone to your own Cloudflare account with one button, so people you invite can comment in your app.",
  },
  {
    file: "security.md",
    description: "What Thisone protects, what a comment can make an agent do, and what is up to you.",
  },
  {
    file: "custom-ui.md",
    description: "Build your own comment UI with unstyled React parts, or use the selection and screenshots alone.",
  },
  {
    file: "backends.md",
    description: "Connect Thisone to your own system: the interfaces, the HTTP API and the states of a comment.",
  },
  {
    file: "cli.md",
    description: "Every command, variable and MCP tool that connects your agent to a Thisone server.",
  },
];

const slugs = new Map(PAGE_LIST.map(({ file, slug }) => [file, slug ?? file.replace(/\.md$/, "")]));

function rewriteLink(target, file) {
  if (/^(https?:|mailto:|#)/.test(target)) return target;
  const [path, hash] = target.split("#");
  const fragment = hash ? `#${hash}` : "";
  const slug = slugs.get(path);
  if (slug) return `/${slug === "index" ? "" : slug}${fragment}`;
  if (path.startsWith("../")) return `${REPOSITORY}/blob/main/${path.slice(3)}${fragment}`;
  throw new Error(`docs/${file} links to ${target}, which is not in the documentation`);
}

export async function syncDocs() {
  const files = (await readdir(SOURCE)).filter((name) => name.endsWith(".md"));
  const missing = files.filter((name) => !slugs.has(name));
  if (missing.length > 0) throw new Error(`Add to the list in site/scripts/sync-docs.mjs: ${missing.join(", ")}`);

  await mkdir(PAGES, { recursive: true });
  const expected = new Set([...slugs.values()].map((slug) => `${slug}.md`));
  for (const name of await readdir(PAGES)) {
    if (!expected.has(name) && name.endsWith(".md")) await unlink(new URL(name, PAGES));
  }

  for (const [order, { file, label, title, description }] of PAGE_LIST.entries()) {
    const text = await readFile(new URL(file, SOURCE), "utf8");
    const heading = /^# (.+)\n+/.exec(text);
    if (!heading) throw new Error(`docs/${file} does not start with a heading`);
    const frontmatter = [
      "---",
      `title: ${JSON.stringify(title ?? heading[1])}`,
      `description: ${JSON.stringify(description)}`,
      "sidebar:",
      `  order: ${order}`,
      `  label: ${JSON.stringify(label ?? heading[1])}`,
      "---",
    ].join("\n");
    const body = text.slice(heading[0].length).replace(/\]\(([^)\s]+)\)/g, (_, target) => `](${rewriteLink(target, file)})`);
    await writeFile(new URL(`${slugs.get(file)}.md`, PAGES), `${frontmatter}\n\n${body}`);
  }
}

/** Makes the pages before a build, and keeps them up to date in `astro dev`. */
export function docsFromRepository() {
  return {
    name: "thisone-docs",
    hooks: {
      "astro:config:setup": syncDocs,
      "astro:server:setup": ({ server, logger }) => {
        const folder = fileURLToPath(SOURCE);
        server.watcher.add(folder);
        server.watcher.on("change", (path) => {
          if (path.startsWith(folder)) syncDocs().catch((error) => logger.error(error.message));
        });
      },
    },
  };
}
