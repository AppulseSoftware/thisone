// Runs the Vite plugin in a copy of the example site, with a script that stands in for an agent:
// `node e2e/local.mjs [chromium | webkit]`. With --real=claude or --real=codex it uses that agent, once.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as playwright from "playwright";

const root = new URL("..", import.meta.url).pathname;
const example = `${root}examples/react-site`;
const output = `${root}e2e/output`;
const real = process.argv.find((arg) => arg.startsWith("--real="))?.slice(7);
const browserName = process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? "chromium";
const SITE = "http://localhost:4199/";

const state = await realpath(await mkdtemp(join(tmpdir(), "thisone-local-")));
const site = join(state, "site");
const bin = join(state, "bin");
const calls = join(state, "calls");
const card = join(site, "src/PricingCard.jsx");

const step = (name) => console.log(`ok  ${name}`);
async function until(check, what, ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = await Promise.resolve().then(check).catch(() => null);
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** Prints what `claude -p --output-format stream-json` prints, and does what the comment says. */
const FAKE_CLAUDE = `#!/usr/bin/env node
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const args = process.argv.slice(2);
const prompt = readFileSync(0, "utf8");
const resumed = args.includes("--resume") ? args[args.indexOf("--resume") + 1] : null;
const id = resumed ?? randomUUID();
const log = (type) => appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ type, id, resumed, args, prompt, cwd: process.cwd() }) + "\\n");
const print = (event) => console.log(JSON.stringify({ session_id: id, ...event }));
log("start");
print({ type: "system", subtype: "init" });
let result = "I changed it";
if (prompt.includes("Break")) {
  print({ type: "result", is_error: true, result: "Please run /login" });
  process.exit(1);
}
if (prompt.includes("Slowly")) await new Promise((resolve) => setTimeout(resolve, 2500));
if (prompt.includes("Hang")) await new Promise((resolve) => setTimeout(resolve, 60_000));
if (prompt.includes("Which one")) result = "Question: The first or the second?";
if (prompt.includes("Say Get")) {
  const file = ${JSON.stringify(card)};
  writeFileSync(file, readFileSync(file, "utf8").replace("Buy {", "Get {"));
}
print({ type: "result", is_error: false, result });
log("end");
`;
const readCalls = async () =>
  (await readFile(calls, "utf8").catch(() => "")).split("\n").filter(Boolean).map((line) => JSON.parse(line));
const starts = async () => (await readCalls()).filter(({ type }) => type === "start");

let vite;
async function startVite() {
  vite = spawn(join(site, "node_modules/.bin/vite"), ["--port", "4199", "--strictPort"], {
    cwd: site,
    env: { ...process.env, ...(!real && { PATH: `${bin}:${process.env.PATH}` }) },
  });
  vite.log = "";
  for (const stream of [vite.stdout, vite.stderr]) stream.on("data", (data) => (vite.log += data));
  await until(async () => (await fetch(SITE)).ok, "the dev server");
}
async function stopVite() {
  vite.kill();
  await until(() => vite.exitCode !== null || vite.signalCode !== null, "the dev server to stop");
}

let browser;
const problems = [];
try {
  await mkdir(output, { recursive: true });
  await mkdir(bin);
  // Not a link to all of node_modules, because the plugin keeps its comments in there.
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
  // macOS reports the files that were just copied late, and Vite then restarts in the middle of it.
  let code = (await readFile(config, "utf8")).replace("build:", "server: { watch: { usePolling: true } }, build:");
  if (real === "codex") {
    code = code
      .replace("import thisone from", "import thisone, { codex } from")
      .replace("thisone()", 'thisone({ agent: codex({ args: ["--skip-git-repo-check"] }) })');
  }
  await writeFile(config, code);

  await startVite();
  browser = await playwright[browserName].launch();
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto(SITE);
  const widget = page.frameLocator("thisone-widget iframe");
  /** Around the iframe, in the page. */
  const shell = page.locator("thisone-widget");
  const commentButton = shell.getByRole("button", { name: "Comment", exact: true });
  const settle = () =>
    page.waitForFunction(
      () => document.querySelector("thisone-widget").shadowRoot.querySelector(".capsule").getAnimations().length === 0,
    );
  const itemOf = (text) => widget.locator(".comment", { hasText: text });
  const comment = async (text) => {
    await commentButton.waitFor();
    await settle();
    await commentButton.click();
    await shell.getByText("Click an element or drag an area").waitFor();
    const box = await page.locator(".card").last().getByRole("button").boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await widget.getByLabel("What should change?").waitFor();
    await settle();
    // Not `fill`, because the form should have the focus by itself. Safari does not allow that before
    // the first click in the iframe.
    if (browserName === "webkit") await widget.getByLabel("What should change?").click();
    await page.keyboard.type(text);
    await settle();
    await widget.getByRole("button", { name: "Send", exact: true }).click();
    await itemOf(text).waitFor();
  };
  const reply = async (to, text) => {
    const button = itemOf(to).getByRole("button", { name: "Reply", exact: true });
    if (await button.count()) await button.click();
    await itemOf(to).getByRole("textbox", { name: "Reply" }).fill(text);
    await itemOf(to).getByRole("button", { name: "Send reply" }).click();
    await itemOf(to).locator(".reply", { hasText: text }).waitFor();
  };

  if (real) {
    await comment('Say "Get" instead of "Buy" on this button. Only change that word.');
    await itemOf("Say").getByText("Resolved").waitFor({ timeout: 240_000 });
    await page.getByRole("button", { name: "Get Pair" }).waitFor();
    await reply("Say", 'Which word did you replace? Answer with "It was: " and that word, and change nothing.');
    await itemOf("Say").locator(".reply[data-agent]", { hasText: /It was: "?Buy/ }).waitFor({ timeout: 240_000 });
    await new Promise((resolve) => setTimeout(resolve, 900));
    await page.screenshot({ path: `${output}/local-${real}.png` });
    console.log(await itemOf("Say").innerText());
    console.log(await itemOf("Say").getByRole("button", { name: "Terminal" }).getAttribute("title"));
    step(`${real} changes the site, and a reply continues its thread`);
  } else {
    // --- One comment, one thread ---
    await comment("Say Get instead");
    await itemOf("Say Get").getByText("I changed it").waitFor();
    await itemOf("Say Get").getByText("Resolved").waitFor();
    await page.getByRole("button", { name: "Get Pair" }).waitFor();
    const [first] = await starts();
    assert.equal(first.resumed, null);
    assert.equal(first.cwd, site);
    const screenshot = first.prompt.match(/outlined in red: (.+)/)[1];
    assert.ok((await readFile(screenshot)).length > 1000 && screenshot.startsWith(site));
    const [button] = JSON.parse(first.prompt.match(/\n(\{\n[\s\S]*\n\})\n/)[1]).elements;
    assert.equal(button.source.file, "src/PricingCard.jsx");
    await writeFile(`${output}/local-prompt.txt`, first.prompt);
    step("without an invite, a comment starts an agent, and its change shows on the page");

    await page.reload();
    await itemOf("Say Get").getByText("Resolved").waitFor();
    step("the list stays open when the page reloads");

    await comment("Which one is it");
    await itemOf("Which one").getByText("Needs your reply").waitFor();
    await itemOf("Which one").getByText("The first or the second?").waitFor();
    const second = (await starts())[1];
    assert.equal(second.resumed, null);
    assert.notEqual(second.id, first.id);
    await new Promise((resolve) => setTimeout(resolve, 900));
    await page.screenshot({ path: `${output}/local-question.png` });
    step("another comment gets its own thread, which can ask something");

    // --- Pins ---
    const listToggle = shell.getByRole("button", { name: "Comments (" });
    await listToggle.click();
    const isListOpen = async () => (await listToggle.getAttribute("aria-expanded")) === "true";
    assert.equal(await isListOpen(), false);
    await page.mouse.move(100, 300);
    const pins = page.locator("thisone-widget .pin");
    assert.deepEqual(await pins.evaluateAll((all) => all.map((pin) => pin.dataset.status)), ["asked"]);
    const besideButton = async () => {
      const target = await page.locator(".card").last().getByRole("button").boundingBox();
      const pin = await pins.boundingBox();
      const isBeside = Math.abs(pin.x - target.x - target.width) < 12 && Math.abs(pin.y + pin.height - target.y) < 12;
      return isBeside && pin;
    };
    await until(besideButton, "the pin at the button");
    const { y } = await pins.boundingBox();
    const atRest = await shell.locator(".capsule").evaluate((capsule) => capsule.style.translate);
    assert.equal(atRest, "-20px -20px", "moving right after a click is not a drag");
    await page.mouse.wheel(0, 120);
    await until(async () => Math.abs((await pins.boundingBox()).y - y) > 50, "the page to scroll");
    await until(besideButton, "the pin at the button after scrolling");
    await page.setViewportSize({ width: 700, height: 800 });
    await until(besideButton, "the pin at the button in a narrow window");
    await page.setViewportSize({ width: 1100, height: 800 });
    // Not text or names, because scripts of the page can read this.
    const html = await page.evaluate(() => document.querySelector("thisone-widget").shadowRoot.innerHTML);
    assert.ok(!html.includes("Which one") && !html.includes("The first or"));
    step("a pin follows the element of an unfinished comment");

    await until(besideButton, "the pin at the button again");
    await pins.hover();
    await new Promise((resolve) => setTimeout(resolve, 900));
    assert.ok(await besideButton(), "a pin stays in place under the pointer");
    await page.screenshot({ path: `${output}/local-pins.png` });
    await pins.click();
    await widget.getByRole("button", { name: "Close", exact: true }).waitFor();
    assert.equal(await widget.locator(".comment").count(), 1);
    await new Promise((resolve) => setTimeout(resolve, 900));
    await page.screenshot({ path: `${output}/local-pin.png` });
    await until(besideButton, "the open pin at the button");
    await page.keyboard.press("Escape");
    await widget.getByRole("button", { name: "Close", exact: true }).waitFor({ state: "detached" });
    await pins.click();
    await widget.getByRole("textbox", { name: "Reply" }).focus();
    await page.keyboard.type("typed");
    assert.equal(await widget.getByRole("textbox", { name: "Reply" }).inputValue(), "typed");
    await widget.getByRole("button", { name: "Close", exact: true }).click();
    await listToggle.click();
    await itemOf("Say Get").waitFor();
    step("a pin opens its comment, and Escape goes back");

    const options = shell.getByRole("button", { name: "Options" });
    const togglePins = async () => {
      await options.click();
      await shell.getByRole("menuitemcheckbox", { name: "Show pins on the page" }).click();
    };
    await togglePins();
    await new Promise((resolve) => setTimeout(resolve, 900));
    await page.screenshot({ path: `${output}/local-options.png` });
    await pins.waitFor({ state: "detached" });
    await page.reload();
    await commentButton.waitFor();
    assert.ok(await isListOpen());
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal(await pins.count(), 0);
    await togglePins();
    await pins.waitFor();
    await page.mouse.click(100, 300);
    await shell.getByRole("menu").waitFor({ state: "detached" });
    step("pins can be turned off, which the browser remembers");

    await options.click();
    await shell.getByRole("menuitem", { name: "Hide for this session" }).click();
    const host = page.locator("thisone-widget");
    await host.waitFor({ state: "detached" });
    await page.reload();
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal(await host.count(), 0);
    const otherTab = await context.newPage();
    await otherTab.goto(SITE);
    await otherTab.locator("thisone-widget").getByRole("button", { name: "Options" }).waitFor();
    await otherTab.close();
    await page.evaluate(() => (location.hash = "#thisone"));
    await commentButton.waitFor();
    await page.goto(SITE);
    if (!(await isListOpen())) await listToggle.click();
    await itemOf("Which one").waitFor();
    step("the widget can be hidden for a session, and brought back");

    await reply("Which one", "The second");
    await itemOf("Which one").getByText("Resolved").waitFor();
    const third = (await starts())[2];
    assert.deepEqual([third.resumed, third.prompt], [second.id, "The second"]);
    await reply("Say Get", "Thanks");
    await until(async () => (await starts()).length === 4, "the fourth run");
    assert.equal((await starts())[3].resumed, first.id);
    const command = await itemOf("Say Get").getByRole("button", { name: "Terminal" }).getAttribute("title");
    assert.match(command, new RegExp(`^Copy: cd .+ && claude --resume ${first.id}$`));
    step("a reply continues the thread of that comment");

    await comment("Slowly change A");
    await comment("Slowly change B");
    await itemOf("change A").getByText("In progress").waitFor();
    await itemOf("change B").getByText("Waiting for an agent").waitFor();
    await reply("change A", "And also this");
    await itemOf("change B").getByText("Resolved").waitFor();
    await itemOf("change A").getByText("Resolved").waitFor();
    const order = (await readCalls()).slice(8);
    assert.deepEqual(order.map(({ type }) => type), ["start", "end", "start", "end", "start", "end"]);
    const [a, , again] = order;
    assert.deepEqual([again.resumed, again.prompt], [a.id, "And also this"]);
    step("agents take turns, and a reply during a turn comes right after it");

    await comment("Slowly change C");
    await comment("Slowly change D");
    await listToggle.click();
    await page.mouse.move(100, 300);
    await new Promise((resolve) => setTimeout(resolve, 700));
    await page.screenshot({ path: `${output}/local-pins-stacked.png` });
    const [left, right] = await pins.evaluateAll((all) => all.map((pin) => pin.getBoundingClientRect().x).sort((a, b) => a - b));
    assert.equal(right - left, 20);
    await until(async () => (await pins.count()) === 0, "the pins to go away");
    await listToggle.click();
    step("pins on the same element are next to each other, and go away when it is done");

    await comment("Break");
    await itemOf("Break").getByText("Claude stopped: Please run /login").waitFor();
    await itemOf("Break").getByText("Needs your reply").waitFor();
    await reply("Break", "Try again");
    await until(async () => (await starts()).at(-1).prompt.includes("Try again"), "another try");
    const retry = (await starts()).at(-1);
    assert.ok(retry.resumed === null && retry.prompt.includes("left a comment"));
    step("a failure is shown, and a reply tries again");

    await comment("Hang in there");
    await itemOf("Hang").getByText("In progress").waitFor();

    // --- Only for this machine, and this page ---
    const script = await page.locator("script[data-local]").getAttribute("src");
    const { origin, port } = new URL(script);
    const statusOf = (path, headers = {}) =>
      new Promise((resolve, reject) =>
        request({ host: "127.0.0.1", port, path, headers }, (response) => {
          response.resume();
          resolve(response.statusCode);
        }).on("error", reject).end(),
      );
    assert.equal(await statusOf("/frame"), 200);
    assert.equal(await statusOf("/frame", { Host: `evil.example:${port}` }), 403);
    assert.equal(await statusOf("/v1/comments"), 401);
    const frame = await fetch(`${origin}/frame`);
    assert.equal(frame.headers.get("access-control-allow-origin"), null);
    assert.match(frame.headers.get("content-security-policy"), /frame-ancestors http:\/\/localhost:\* /);
    assert.equal(await page.evaluate((url) => fetch(url).then(() => "read", () => "blocked"), `${origin}/frame`), "blocked");
    step("other sites cannot read the token or use another name for this machine");

    await stopVite();
    await startVite();
    await page.goto(SITE);
    await shell.getByRole("button", { name: "Comments (" }).click();
    await itemOf("Hang").getByText("The dev server stopped before this was done").waitFor();
    await itemOf("Say Get").getByText("Resolved").waitFor();
    const before = (await starts()).length;
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal((await starts()).length, before);
    step("comments survive a restart, which does not start agents by itself");
  }
  assert.deepEqual(problems, []);

  if (!real) {
    const build = spawn(join(site, "node_modules/.bin/vite"), ["build"], { cwd: site });
    await until(() => build.exitCode === 0, "the build");
    assert.ok(!(await readFile(join(site, "dist/index.html"), "utf8")).includes("data-local"));
    step("a build has nothing of it");
  }
} catch (error) {
  console.error(vite?.log, "Page problems:", problems);
  for (const page of browser?.contexts().flatMap((context) => context.pages()) ?? []) {
    await page.screenshot({ path: `${output}/failure-local.png` }).catch(() => {});
  }
  throw error;
} finally {
  await browser?.close();
  vite?.kill();
}
