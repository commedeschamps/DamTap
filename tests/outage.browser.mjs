import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

test(
  "stopped Spring server produces honest failures on every data route",
  { timeout: 60000 },
  async () => {
    const browser = await chromium.launch({
      channel: process.env.DAMTAP_BROWSER_CHANNEL,
    });
    const page = await browser.newPage();
    try {
      for (const path of ["/", "/offers", "/offers/1"]) {
        await page.goto(`${process.env.DAMTAP_TEST_URL}${path}`);
        await page
          .getByRole("heading", { name: "Не удалось загрузить предложения" })
          .waitFor();
        assert.equal(await page.locator(".offer-card").count(), 0);
        assert.equal(await page.locator(".detail-summary").count(), 0);
        await page
          .getByRole("button", { name: "Повторить загрузку" })
          .waitFor();
      }
      await mkdir(new URL("../output/playwright/", import.meta.url), {
        recursive: true,
      });
      for (const width of [320, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const heading = await page
          .getByRole("heading", { name: "Не удалось загрузить предложения" })
          .boundingBox();
        const message = await page
          .locator("main")
          .getByRole("alert")
          .boundingBox();
        const retry = await page
          .getByRole("button", { name: "Повторить загрузку" })
          .boundingBox();
        assert.ok(
          message.y - heading.y - heading.height <= 32,
          "Error explanation stays next to its heading",
        );
        assert.ok(
          retry.y - message.y - message.height <= 32,
          "Retry action stays next to the explanation",
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1,
          ),
        );
        await page.screenshot({
          path: new URL(
            `../output/playwright/outage-${width}.png`,
            import.meta.url,
          ).pathname,
        });
      }
    } finally {
      await browser.close();
    }
  },
);
