import { readFile, readdir } from "node:fs/promises";
import { SourceMap } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Comment, StackFrame } from "@appulse/thisone-protocol";

export interface Located {
  comment: Comment;
  /** True when some positions are still in the bundle, because no local map belongs to it. */
  incomplete: boolean;
}

/**
 * Replaces positions in the deployed bundle with files and lines, using the maps in `directory`.
 * A map is found by the bundle's file name, so bundle names need a content hash: that is what tells
 * a map of this build from one of another build.
 */
export async function locate(comment: Comment, directory: string): Promise<Located> {
  const paths = await listMaps(directory);
  const maps = new Map<string, Promise<LocalMap | null>>();
  let incomplete = false;

  const locateFrame = async (frame: StackFrame): Promise<StackFrame> => {
    const { fileName, lineNumber, columnNumber } = frame;
    if (!fileName || !/^https?:/.test(fileName) || !lineNumber || !columnNumber) return frame;
    let loading = maps.get(fileName);
    if (!loading) {
      const path = findMap(fileName, paths);
      loading = path ? loadMap(join(directory, path)) : Promise.resolve(null);
      maps.set(fileName, loading);
    }
    const map = await loading;
    const entry = map?.map.findEntry(lineNumber - 1, columnNumber - 1);
    if (!map || !entry || !("originalSource" in entry)) {
      incomplete = true;
      return frame;
    }
    return {
      ...frame,
      fileName: toProjectPath(entry.originalSource, map),
      lineNumber: entry.originalLine + 1,
      columnNumber: entry.originalColumn,
    };
  };

  const elements = await Promise.all(
    comment.elements.map(async (element) => {
      const stack = await Promise.all(element.stack.map(locateFrame));
      if (element.source) return { ...element, stack };
      // The innermost component of the site itself, not of a library.
      const own = stack.find(
        ({ fileName }) => fileName && !/^https?:/.test(fileName) && !fileName.includes("node_modules"),
      );
      const source = own?.fileName
        ? { file: own.fileName, line: own.lineNumber, column: own.columnNumber }
        : null;
      return { ...element, stack, source };
    }),
  );
  return { comment: { ...comment, elements }, incomplete };
}

interface LocalMap {
  map: SourceMap;
  /** What the sources in the map are relative to. */
  base: string;
}

async function listMaps(directory: string): Promise<string[]> {
  const files = await readdir(directory, { recursive: true }).catch(() => []);
  return files.filter((file) => file.endsWith(".map")).map((file) => file.split(sep).join("/"));
}

/** The page chooses `url`, so it only selects from `paths` and never becomes a path itself. */
function findMap(url: string, paths: string[]): string | null {
  if (!URL.canParse(url)) return null;
  const wanted = `${new URL(url).pathname}.map`;
  const name = wanted.slice(wanted.lastIndexOf("/"));
  const sameName = paths.filter((path) => `/${path}`.endsWith(name));
  const samePath = sameName.filter((path) => wanted.endsWith(`/${path}`));
  const [match, ...others] = samePath.length > 0 ? samePath : sameName;
  return match && others.length === 0 ? match : null;
}

async function loadMap(path: string): Promise<LocalMap | null> {
  try {
    const payload = JSON.parse(await readFile(path, "utf8"));
    return { map: new SourceMap(payload), base: resolve(dirname(path), payload.sourceRoot ?? "") };
  } catch {
    return null;
  }
}

/** Relative to the current directory, which is the project the agent works in. */
function toProjectPath(source: string, { base }: LocalMap): string {
  if (source.startsWith("file://")) return relative(process.cwd(), fileURLToPath(source));
  // webpack://name/./src/file.js?hash is already relative to the project.
  const bundled = source.match(/^\w+:\/\/[^/]*\/(?:\.\/)?([^?]*)/)?.[1];
  return bundled ?? relative(process.cwd(), resolve(base, source));
}
