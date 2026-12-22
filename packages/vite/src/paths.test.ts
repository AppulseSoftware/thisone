import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Comment } from "@appulse/thisone-protocol";
import { expect, test } from "vitest";
import { completePaths } from "./paths.js";

const cwd = mkdtempSync(join(tmpdir(), "thisone-paths-"));
const add = (path: string, content: string) => {
  mkdirSync(join(cwd, path, ".."), { recursive: true });
  writeFileSync(join(cwd, path), content);
  return join(cwd, path);
};
const files = [
  add("src/Card.tsx", "function Card() {}"),
  add("src/menu/index.tsx", "function Menu() {}"),
  add("src/list/index.tsx", "function List() {}"),
  add("node_modules/ui/Card.tsx", "function Card() {}"),
];

function complete(file: string, component: string) {
  const comment = {
    elements: [{ componentName: component, source: { file, line: 1, column: 1 }, stack: [] }],
  } as unknown as Comment;
  return completePaths(comment, files, cwd).elements[0]?.source?.file;
}

test("a file name gets its directory, also with a leading slash", () => {
  expect(complete("Card.tsx", "Card")).toBe("src/Card.tsx");
  expect(complete("/src/Card.tsx", "Card")).toBe("src/Card.tsx");
});

test("files with the same name are told apart by the component", () => {
  expect(complete("index.tsx", "List")).toBe("src/list/index.tsx");
});

test("a name stays as it is when it could be several files, or none", () => {
  expect(complete("index.tsx", "Unknown")).toBe("index.tsx");
  expect(complete("Gone.tsx", "Gone")).toBe("Gone.tsx");
});
