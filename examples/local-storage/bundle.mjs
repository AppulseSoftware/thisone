// Makes the two files for a site without a bundler: `node bundle.mjs <directory>`.
// appulse.software/thisone runs these.
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";
import { licensesOf } from "../../packages/widget/scripts/licenses.mjs";

const directory = process.argv[2];
if (!directory) throw new Error("Pass the directory for the files");
const { metafile } = await build({
  entryPoints: { widget: "@appulse/thisone-widget/page", frame: "src/frame.ts" },
  outdir: resolve(directory),
  absWorkingDir: import.meta.dirname,
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2023",
  jsx: "automatic",
  legalComments: "none",
  conditions: ["source"],
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "info",
  metafile: true,
});
await writeFile(resolve(directory, "third-party.txt"), await licensesOf([metafile], import.meta.dirname));
