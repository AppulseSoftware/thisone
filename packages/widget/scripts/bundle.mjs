// Builds the files a server hosts: thisone.js (the loader), widget.js (what is on the page) and frame.js
// (the comments, in the iframe). The Vite plugin has a server too.
import { cp, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { licensesOf } from "./licenses.mjs";

const output = new URL("../../server/public/", import.meta.url).pathname;
const shared = {
  bundle: true,
  minify: true,
  target: "es2023",
  logLevel: "info",
  legalComments: "none",
  metafile: true,
  conditions: ["source"],
  define: { "process.env.NODE_ENV": '"production"' },
};
const modules = { ...shared, format: "esm" };

const results = [
  await build({ ...shared, entryPoints: ["src/loader.ts"], outfile: `${output}thisone.js`, format: "iife" }),
  await build({ ...modules, entryPoints: ["src/page.tsx"], outfile: `${output}widget.js`, jsx: "automatic" }),
  await build({ ...modules, entryPoints: ["src/frame/main.tsx"], outfile: `${output}frame.js`, jsx: "automatic" }),
];
const metafiles = results.map((result) => result.metafile);
await writeFile(`${output}third-party.txt`, await licensesOf(metafiles, process.cwd()));

const names = ["thisone.js", "widget.js", "frame.js", "third-party.txt"];
const vite = new URL("../../vite/widget/", import.meta.url).pathname;
await Promise.all(names.map((name) => cp(output + name, vite + name)));
