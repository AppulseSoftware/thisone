import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** Asks for a secret without showing it. Takes one line from a pipe too. */
export function readSecret(question: string): Promise<string> {
  const isTerminal = process.stdin.isTTY === true;
  if (isTerminal) process.stderr.write(question);
  // Readline repeats what is typed on its output, so it gets one that shows nothing.
  const hidden = new Writable({ write: (_chunk, _encoding, done) => done() });
  const lines = createInterface({ input: process.stdin, output: hidden, terminal: isTerminal });

  return new Promise((resolve, reject) => {
    let answer = "";
    lines.once("line", (line) => {
      answer = line.trim();
      lines.close();
    });
    lines.once("close", () => {
      if (isTerminal) process.stderr.write("\n");
      if (answer) resolve(answer);
      else reject(new Error("No code was given"));
    });
  });
}
