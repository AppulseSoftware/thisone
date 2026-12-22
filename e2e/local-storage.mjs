// Checks the ready-made widget with a transport of its own. Pass firefox or webkit to use another browser.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import * as playwright from "playwright";

const example = fileURLToPath(new URL("../examples/local-storage", import.meta.url));
const { createServer } = await import(`${example}/node_modules/vite/dist/node/index.js`);
const server = await createServer({ root: example, server: { port: 4183, strictPort: true } });
await server.listen();
const browser = await playwright[process.argv[2] ?? "chromium"].launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await page.goto("http://localhost:4183/");
  const shell = page.locator("thisone-widget");
  const widget = page.frameLocator("thisone-widget iframe");
  const comments = () => page.evaluate(() => JSON.parse(localStorage.getItem("thisone-comments") ?? "[]"));
  const comment = async (target, text) => {
    await shell.getByRole("button", { name: "Comment", exact: true }).click();
    await shell.getByText("Click an element or drag an area").waitFor();
    const box = await target.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await widget.getByLabel("What should change?").fill(text);
    await widget.getByRole("button", { name: "Send", exact: true }).click();
    await widget.getByText(text).waitFor();
  };

  await comment(page.locator("strong"), "Make this red");
  const [saved] = await comments();
  assert.equal(saved.body, "Make this red");
  assert.equal(saved.hasScreenshot, true);
  console.log("ok  a comment goes to the transport of the site");

  // It is in a group with a label, which React Grab names instead.
  assert.equal(await page.evaluate((selector) => document.querySelector(selector)?.localName, saved.elements[0].selector), "strong");
  console.log("ok  the selector finds the element itself");

  await page.evaluate(() => {
    const [comment] = JSON.parse(localStorage.getItem("thisone-comments"));
    const reply = { id: "1", author: null, body: "It is red now.", createdAt: new Date().toISOString() };
    localStorage.setItem("thisone-comments", JSON.stringify([{ ...comment, status: "resolved", replies: [reply] }]));
  });
  await widget.getByText("It is red now.").waitFor();
  await widget.getByRole("button", { name: "Reply", exact: true }).click();
  await widget.getByRole("textbox", { name: "Reply" }).fill("Darker");
  await widget.getByRole("button", { name: "Send reply" }).click();
  await widget.getByText("Waiting for an agent").waitFor();
  assert.equal((await comments())[0].replies.at(-1).body, "Darker");
  await page.reload();
  await widget.getByText("Darker").waitFor();
  console.log("ok  answers go both ways, and are still there after a reload");

  // The site opens the form itself.
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    document.querySelector("thisone-widget").remove();
    const { mountWidget } = await import("/@id/@appulse/thisone-widget/page");
    const own = mountWidget({ frame: "/frame.html" });
    own.compose(document.querySelector("h1"));
    window.own = own;
  });
  const field = widget.getByLabel("What should change?");
  await field.waitFor();
  await page.evaluate(() => window.own.draft("Say Bills"));
  await page.waitForTimeout(300);
  assert.equal(await field.inputValue(), "Say Bills");
  assert.equal(await page.evaluate(() => document.activeElement.localName), "body", "it does not take the focus");
  await field.fill("Mine");
  await page.evaluate(() => window.own.draft("Not over this"));
  await page.waitForTimeout(200);
  assert.equal(await field.inputValue(), "Mine");
  await page.evaluate(() => window.own.close());
  await field.waitFor({ state: "detached" });
  await shell.getByRole("button", { name: "Comment", exact: true }).waitFor();
  console.log("ok  the site can open the form, fill it in and close it, without taking the focus");
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
  await server.close();
}
