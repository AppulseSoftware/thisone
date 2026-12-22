// Takes the pictures for the product page: `node e2e/shots.mjs <directory>`. A script stands in for the agent.
import { spawn } from "node:child_process";
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const output = resolve(process.argv[2] ?? "e2e/output");
const example = new URL("../examples/react-site", import.meta.url).pathname;
const SITE = "http://localhost:4198/";
const state = await realpath(await mkdtemp(join(tmpdir(), "thisone-shots-")));
const site = join(state, "site");
const bin = join(state, "bin");

const FAKE_CLAUDE = `#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
const prompt = readFileSync(0, "utf8");
const print = (event) => console.log(JSON.stringify({ session_id: "1b0c5a4e-0000-4000-8000-000000000000", ...event }));
print({ type: "system", subtype: "init" });
let result = "Question: I can make it yellow, like the strap, or keep it blue and make it bigger. Which one?";
if (prompt.includes("Yellow")) {
  const file = ${JSON.stringify(join(site, "src/PricingCard.jsx"))};
  writeFileSync(file, readFileSync(file, "utf8").replace('className="buy"', 'className="buy" style={{ background: "var(--lemon)", color: "var(--deep)" }}'));
  result = "Done. The button uses the yellow of the strap now, with dark text so it stays readable.";
}
print({ type: "result", is_error: false, result });
`;

await mkdir(bin);
await cp(example, site, { recursive: true, filter: (path) => !/\/(node_modules|dist)$/.test(path) });
await mkdir(join(site, "node_modules"));
for (const name of await readdir(`${example}/node_modules`)) {
  if (name !== ".thisone" && name !== ".vite") {
    await symlink(`${example}/node_modules/${name}`, join(site, "node_modules", name));
  }
}
await writeFile(join(bin, "package.json"), '{ "type": "module" }');
await writeFile(join(bin, "claude"), FAKE_CLAUDE);
await chmod(join(bin, "claude"), 0o755);
const config = join(site, "vite.config.js");
await writeFile(config, (await readFile(config, "utf8")).replace("build:", "server: { watch: { usePolling: true } }, build:"));

const vite = spawn(join(site, "node_modules/.bin/vite"), ["--port", "4198", "--strictPort"], {
  cwd: site,
  env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
});
const browser = await chromium.launch();
try {
  for (let tries = 0; !(await fetch(SITE).catch(() => null))?.ok; tries++) {
    if (tries > 200) throw new Error("The dev server did not start");
    await new Promise((done) => setTimeout(done, 50));
  }
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 });
  await page.goto(SITE);
  const shell = page.locator("thisone-widget");
  const widget = page.frameLocator("thisone-widget iframe");
  const rest = () => new Promise((done) => setTimeout(done, 1200));

  await rest();
  await shell.getByRole("button", { name: "Comment", exact: true }).click();
  await shell.getByText("Click an element or drag an area").waitFor();
  const target = await page.locator(".card").last().getByRole("button").boundingBox();
  await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
  await widget.getByLabel("What should change?").fill("This one should stand out more");
  await rest();
  await page.screenshot({ path: join(output, "compose.png") });
  await widget.getByRole("button", { name: "Send", exact: true }).click();
  await widget.getByText("Needs your reply").waitFor();
  await shell.getByRole("button", { name: "Comments (" }).click();
  await shell.locator(".pin").click();
  await rest();
  await page.screenshot({ path: join(output, "question.png") });
  await widget.getByRole("textbox", { name: "Reply" }).fill("Yellow");
  await widget.getByRole("button", { name: "Send reply" }).click();
  await widget.getByText("Resolved").waitFor();
  await rest();
  await page.screenshot({ path: join(output, "done.png") });
} finally {
  await browser.close();
  vite.kill();
}
