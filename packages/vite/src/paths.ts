import { readFileSync } from "node:fs";
import { relative } from "node:path";
import type { Comment } from "@appulse/thisone-protocol";

/**
 * Completes the file names in a comment. Vite's source maps have names without a directory, such as
 * index.tsx, so this looks for them in `files`: the absolute paths of what the page has loaded.
 */
export function completePaths(comment: Comment, files: string[], cwd: string): Comment {
  const own = files.filter((file) => !file.includes("/node_modules/"));

  const complete = (name: string, functionName: string | null): string => {
    const wanted = `/${name.replace(/^(\.?\/)+/, "")}`;
    let matches = own.filter((file) => file.endsWith(wanted));
    if (matches.length > 1 && functionName) matches = matches.filter((file) => read(file).includes(functionName));
    const [match, ...others] = matches;
    return match && others.length === 0 ? relative(cwd, match) : name;
  };

  const elements = comment.elements.map((element) => ({
    ...element,
    source: element.source && {
      ...element.source,
      file: complete(element.source.file, element.componentName),
    },
    stack: element.stack.map((frame) => ({
      ...frame,
      fileName: frame.fileName && complete(frame.fileName, frame.functionName),
    })),
  }));
  return { ...comment, elements };
}

function read(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}
