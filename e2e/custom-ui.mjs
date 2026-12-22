// Checks the React parts in another UI library, and without any styling. Pass firefox or webkit to
// use another browser.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import * as playwright from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const { createServer } = await import(`${root}examples/custom-ui/node_modules/vite/dist/node/index.js`);
const output = `${root}e2e/output`;
await mkdir(output, { recursive: true });

const server = await createServer({ root: `${root}examples/custom-ui`, server: { port: 4181, strictPort: true } });
await server.listen();
const browser = await playwright[process.argv[2] ?? "chromium"].launch();
try {
  for (const path of ["", "plain.html"]) {
    const name = path || "chakra";
    const page = await browser.newPage({ viewport: { width: 1000, height: 760 }, deviceScaleFactor: 2 });
    const problems = [];
    page.on("pageerror", (error) => problems.push(String(error)));
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
    await page.goto(`http://localhost:4181/${path}`);
    const trigger = page.getByRole("button", { name: "Leave a comment" });
    const body = page.getByLabel("Comment", { exact: true });
    const pick = async () => {
      await trigger.click();
      const box = await page.locator(".invoice").first().boundingBox();
      // Near the edge, so it is the box and not something in it.
      await page.mouse.click(box.x + 12, box.y + 6);
      await body.waitFor();
      return box;
    };

    const box = await pick();
    await page.waitForTimeout(700);
    assert.ok(await body.evaluate((element) => element === document.activeElement), "the text has the focus");
    const form = await page.locator("form").boundingBox();
    await page.screenshot({ path: `${output}/custom-${name}.png` });
    assert.ok(form.y >= box.y + box.height && form.y < box.y + box.height + 60, `the form is below the selection: ${JSON.stringify({ box, form })}`);

    await body.fill("Bigger");
    await body.press("ControlOrMeta+Enter");
    await page.locator(".comment", { hasText: "With screenshot" }).getByText("Bigger").waitFor();
    assert.equal(await body.count(), 0);

    await pick();
    await page.getByText("Send screenshot").click();
    await body.fill("Bolder");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await page.locator(".comment", { hasText: "Text only" }).getByText("Bolder").waitFor();

    await pick();
    await body.press("Escape");
    await body.waitFor({ state: "detached" });
    await pick();
    await page.getByRole("button", { name: "Cancel" }).click();
    await body.waitFor({ state: "detached" });
    assert.equal(await page.locator(".comment").count(), 2);

    assert.deepEqual(problems, []);
    await page.close();
    console.log(`ok  ${name}: select, write, send with and without a screenshot, cancel`);
  }
} finally {
  await browser.close();
  await server.close();
}
