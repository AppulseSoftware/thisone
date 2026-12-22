// Records a demo video of the widget. Needs the local server and the demo site to run, and an invite
// link: node e2e/record.mjs <invite link>. A script plays the agent, but it does change the site.
import { execFileSync, spawn } from "node:child_process";
import { readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const site = `${root}examples/react-site`;
const card = `${site}/src/PricingCard.jsx`;
const { Client } = await import(
  createRequire(`${root}packages/cli/package.json`).resolve("@modelcontextprotocol/sdk/client/index.js")
);
const { StdioClientTransport } = await import(
  createRequire(`${root}packages/cli/package.json`).resolve("@modelcontextprotocol/sdk/client/stdio.js")
);
const build = () => execFileSync("pnpm", ["run", "build"], { cwd: site });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const events = [];
const agent = new Client({ name: "demo", version: "1" });
agent.fallbackNotificationHandler = async (n) => void events.push(n.params);
await agent.connect(new StdioClientTransport({ command: "node", args: [`${root}packages/cli/dist/bin.js`, "mcp"], cwd: site }));

const size = { width: 1280, height: 800 };
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.goto(process.argv[2]);
const widget = page.frameLocator("thisone-widget iframe");
/** Around the iframe, in the page. */
const shell = page.locator("thisone-widget");
await shell.getByRole("button", { name: "Comment", exact: true }).waitFor();

// Frames come from the screen itself, which is sharper than Playwright's own video.
const ffmpeg = spawn("ffmpeg", ["-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg",
  "-i", "-", "-vf", "scale=1920:-2", "-c:v", "libx264", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
  `${root}e2e/output/demo-new.mp4`], { stdio: ["pipe", "inherit", "inherit"] });
const session = await context.newCDPSession(page);
let latest = null;
session.on("Page.screencastFrame", ({ data, sessionId }) => {
  latest = Buffer.from(data, "base64");
  void session.send("Page.screencastFrameAck", { sessionId });
});
await session.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 2560, maxHeight: 1600 });
const begin = Date.now();
let written = 0;
const clock = setInterval(() => {
  for (; latest && written < ((Date.now() - begin) * 30) / 1000; written++) ffmpeg.stdin.write(latest);
}, 10);

let at = { x: 700, y: 760 };
const drawCursor = () =>
  page.evaluate(({ x, y }) => {
    let cursor = document.querySelector("#demo-cursor");
    if (!cursor) {
      cursor = document.createElement("div");
      cursor.id = "demo-cursor";
      cursor.setAttribute("data-thisone-ignore", "");
      cursor.innerHTML =
        '<svg width="26" height="30" viewBox="0 0 26 30"><path d="M3 2v22l6-5 4 9 4-2-4-9h8z" fill="#111" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';
      cursor.style.cssText = "position:fixed;top:-2px;left:-3px;z-index:2147483647;pointer-events:none";
      document.documentElement.append(cursor);
    }
    cursor.style.transform = `translate(${x}px,${y}px)`;
  }, at);
async function moveTo(x, y, ms = 650) {
  const from = at;
  const start = Date.now();
  for (let t = 0; t < 1; ) {
    t = Math.min(1, (Date.now() - start) / ms);
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    at = { x: from.x + (x - from.x) * eased, y: from.y + (y - from.y) * eased };
    await page.mouse.move(at.x, at.y);
    await drawCursor();
  }
}
const centerOf = async (locator) => {
  const { x, y, width, height } = await locator.boundingBox();
  return [x + width / 2, y + height / 2];
};
const press = async (locator) => {
  await moveTo(...(await centerOf(locator)));
  await sleep(120);
  await page.mouse.down();
  await sleep(70);
  await page.mouse.up();
};
const agentEvent = async (count) => {
  while (events.length < count) await sleep(50);
  return { comment_id: events[count - 1].meta.comment_id };
};
const call = (name, args) => agent.callTool({ name, arguments: args });

const original = await readFile(card, "utf8");
try {
  await drawCursor();
  await sleep(500);
  for (const pad of [1, 6, 3, 7]) await press(page.locator(".pad").nth(pad));
  await sleep(300);

  await press(shell.getByRole("button", { name: "Comment", exact: true }));
  await sleep(450);
  await moveTo(...(await centerOf(page.locator(".dial").nth(2))), 800);
  await sleep(250);
  await moveTo(...(await centerOf(page.locator(".screen"))), 500);
  await sleep(250);
  await press(page.getByRole("button", { name: "Buy Pair" }));
  await sleep(900);
  await page.keyboard.type("Say “Get the Pair” instead, that sounds friendlier", { delay: 34 });
  await sleep(400);
  await press(widget.getByRole("button", { name: "Send", exact: true }));
  const first = await agentEvent(1);
  await sleep(900);
  await call("pick_up", first);
  await moveTo(620, 420, 700);
  await writeFile(card, original.replace("Buy {plan}", "Get the {plan}"));
  build();
  await sleep(2600);
  await call("resolve", { ...first, text: "Changed in PricingCard.jsx, for both buttons." });
  await widget.getByText("Changed in PricingCard.jsx").waitFor();
  await sleep(1500);
  await page.reload();
  await shell.getByRole("button", { name: "Comment", exact: true }).waitFor();
  await drawCursor();
  await sleep(1000);

  await press(shell.getByRole("button", { name: "Comment", exact: true }));
  await sleep(400);
  const pads = await page.locator(".pads").boundingBox();
  await moveTo(pads.x - 10, pads.y - 12, 700);
  await page.mouse.down();
  await moveTo(pads.x + pads.width * 0.52, pads.y + pads.height + 12, 1100);
  await sleep(350);
  await page.mouse.up();
  await sleep(900);
  await page.keyboard.type("Make these glow while they play", { delay: 34 });
  await sleep(300);
  await press(widget.getByRole("button", { name: "Send", exact: true }));
  const second = await agentEvent(2);
  await call("pick_up", second);
  await sleep(2400);
  const items = widget.locator(".comment");
  await moveTo(...(await centerOf(items.nth(1))), 600);
  await sleep(900);
  await moveTo(...(await centerOf(items.nth(0))), 400);
  await sleep(1500);
  await call("resolve", { ...second, text: "Done" });
} finally {
  await writeFile(card, original);
  build();
  clearInterval(clock);
  ffmpeg.stdin.end();
  await new Promise((resolve) => ffmpeg.on("close", resolve));
  await rename(`${root}e2e/output/demo-new.mp4`, `${root}e2e/output/demo.mp4`);
  await agent.close();
  await browser.close();
}
