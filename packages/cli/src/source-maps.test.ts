import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Comment } from "@appulse/thisone-protocol";
import { beforeAll, expect, test } from "vitest";
import { locate } from "./source-maps.js";

let directory: string;
const writeMap = (path: string, source: string) =>
  writeFile(
    join(directory, path),
    // Maps line 1, column 1 of the bundle to line 1, column 1 of the source.
    JSON.stringify({ version: 3, sources: [source], names: [], mappings: "AAAA" }),
  );

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "thisone-maps-"));
  await mkdir(join(directory, "a"));
  await mkdir(join(directory, "b"));
  await writeMap("app-1f2e.js.map", "webpack://site/./src/App.jsx?1a2b");
  await writeMap("lib-9c8d.js.map", "webpack://site/./node_modules/ui/button.js");
  await writeMap("a/page.js.map", "webpack://site/./src/a.jsx");
  await writeMap("b/page.js.map", "webpack://site/./src/b.jsx");
});

const locateFiles = async (...files: string[]) => {
  const stack = files.map((fileName) => ({
    functionName: "h",
    fileName,
    lineNumber: 1,
    columnNumber: 1,
  }));
  const comment = { elements: [{ source: null, stack }] } as unknown as Comment;
  const { comment: located, incomplete } = await locate(comment, directory);
  const [element] = located.elements;
  return { source: element?.source, files: element?.stack.map((f) => f.fileName), incomplete };
};

test("finds the file, and skips libraries when choosing the source", async () => {
  const result = await locateFiles(
    "https://example.com/assets/lib-9c8d.js",
    "https://example.com/assets/app-1f2e.js",
  );
  expect(result.source?.file).toBe("src/App.jsx");
  expect(result.files).toEqual(["node_modules/ui/button.js", "src/App.jsx"]);
  expect(result.incomplete).toBe(false);
});

test("reports a bundle of another build instead of guessing", async () => {
  const url = "https://example.com/assets/app-0000.js";
  expect(await locateFiles(url)).toEqual({ source: null, files: [url], incomplete: true });
});

test("tells bundles with the same name apart by their path", async () => {
  expect((await locateFiles("https://example.com/b/page.js")).source?.file).toBe("src/b.jsx");
  expect((await locateFiles("https://example.com/c/page.js")).incomplete).toBe(true);
});

test("a page cannot point at files outside the directory", async () => {
  const result = await locateFiles("https://example.com/..%2f..%2fetc/passwd", "https://[bad");
  expect(result).toMatchObject({ source: null, incomplete: true });
});
