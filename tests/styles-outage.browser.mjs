import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium } from "playwright";

// Only run against local production builds. Delay the server response until the
// streamed fallback and the separately hydrated navigation have both painted.
const [run, reference] = process.argv.slice(2);
assert.match(run ?? "", /^[a-z0-9-]+$/i);
if (reference) assert.match(reference, /^[a-z0-9-]+$/i);
const dir = "output/playwright/styles";
await mkdir(dir, { recursive: true });
await mkdir(`${dir}/${run}`);
const origin = "http://127.0.0.1:3124";
const pending = new Set();
let hold = true;
function fail(response) {
  response.writeHead(503);
  response.end();
}
const api = createServer((req, res) => {
  if (hold) pending.add(res);
  else fail(res);
});
api.listen(0, "127.0.0.1");
await once(api, "listening");
const next = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    process.env.DAMTAP_BUILD_DIR || ".",
    "-p",
    "3124",
    "-H",
    "127.0.0.1",
  ],
  {
    env: {
      ...process.env,
      BACKEND_URL: "http://127.0.0.1:" + api.address().port,
    },
    stdio: "inherit",
  },
);
let browser;
try {
  browser = await chromium.launch();
  for (let attempt = 0; attempt < 50; attempt++) {
    assert.equal(next.exitCode, null);
    if (
      await fetch(origin + "/manifest.webmanifest").then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    hold = true;
    page.setDefaultTimeout(6000);
    await page.goto(origin, { waitUntil: "commit" });
    console.log("Streaming", width);
    await page.locator("header").waitFor({ timeout: 5000 });
    let heroTop;
    for (const [state, id] of [
      ["loading", "#loading-title"],
      ["error", "#api-error-title"],
    ]) {
      await page.locator(id).waitFor({ timeout: 8000 });
      for (const selector of [
        "#hero-title",
        "#food-search",
        "#how-title",
        "#business",
      ]) {
        assert.ok(await page.locator(selector).isVisible(), selector);
      }
      await page.waitForFunction(
        () => document.fonts.status === "loaded",
        undefined,
        { timeout: 4000 },
      );
      await page.evaluate(async () => {
        await Promise.all(
          [...document.querySelectorAll("header img")].map((image) =>
            image.decode(),
          ),
        );
      });
      const heading = await page.locator("#hero-title").boundingBox();
      if (state === "loading") {
        heroTop = heading.y;
        if (width < 768) {
          const slot = await page
            .locator('.hero [role="status"]')
            .boundingBox();
          const hero = await page.locator(".hero").boundingBox();
          assert.ok(
            slot.width >= hero.width * 0.85,
            "Mobile placeholder fills the card slot",
          );
        }
      } else {
        assert.ok(Math.abs(heading.y - heroTop) <= 1, "Hero stays anchored");
      }
      const file = state + "-" + width + ".png";
      const image = await page.screenshot({
        path: dir + "/" + run + "/" + file,
        animations: "disabled",
      });
      hold = false;
      for (const response of pending) fail(response);
      pending.clear();
      if (
        reference &&
        !image.equals(await readFile(dir + "/" + reference + "/" + file))
      ) {
        console.log("Review", file);
        process.exitCode = 1;
      }
    }
    await page.close();
    console.log("Captured", width);
  }
} finally {
  await browser?.close();
  next.kill();
  api.closeAllConnections();
  api.close();
}
