// The licence texts of the packages that ended up in a bundle. Minifying drops them, and they have to come along.
import { readFile, readdir } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

// Code that a package's own build already contains, so that esbuild does not see where it is from.
const INLINED = { "react-grab": ["bippy"] };

/** `metafiles` are esbuild's, `root` is the directory their paths start from. */
export async function licensesOf(metafiles, root) {
  const packages = new Map();
  for (const input of metafiles.flatMap((metafile) => Object.keys(metafile.inputs))) {
    const directory = /^.*\/node_modules\/(?:@[^/]+\/)?[^/]+/.exec(resolve(root, input))?.[0];
    if (!directory || packages.has(directory)) continue;
    packages.set(directory, await describe(directory));
    for (const name of INLINED[basename(directory)] ?? []) {
      const inlined = join(directory, "..", name);
      packages.set(inlined, await describe(inlined));
    }
  }
  const texts = [...new Set(packages.values())].sort((a, b) => a.localeCompare(b));
  return `These files contain code from the packages below.\n\n${texts.join(`\n${"-".repeat(80)}\n\n`)}`;
}

async function describe(directory) {
  const { name, version, license } = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
  const file = (await readdir(directory)).find((entry) => /^licen[cs]e/i.test(entry));
  if (!file) throw new Error(`${name} has no licence file in ${dirname(directory)}`);
  return `${name} ${version} (${license})\n\n${(await readFile(join(directory, file), "utf8")).trim()}\n`;
}
