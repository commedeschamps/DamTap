import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

test(
  "collections share URL, API paging, price drafts, pickup and search",
  { timeout: 60000 },
  async () => {
    const browser = await chromium.launch({
      channel: process.env.DAMTAP_BROWSER_CHANNEL,
    });
    const page = await browser.newPage({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 720 },
    });
    page.setDefaultTimeout(7000);
    const button = (name) => page.getByRole("button", { name });
    const ready = async (predicate) => {
      await page.waitForURL((url) => predicate(url.searchParams));
      await page.locator("main[aria-busy=false]").waitFor();
    };
    try {
      await page.goto(`${process.env.DAMTAP_TEST_URL}/offers?page=1`);
      await page.locator(".catalogue-grid h3").first().waitFor();
      const deals = button(/^Самые выгодные/);
      await deals.focus();
      await page.keyboard.press("Enter");
      await ready(
        (params) => params.get("sort") === "discount" && !params.has("page"),
      );
      assert.equal(await deals.getAttribute("aria-pressed"), "true");
      const sidebar = page.locator(".catalogue-sidebar");
      await page.evaluate(() => window.scrollTo(0, 700));
      const box = await sidebar.boundingBox();
      const header = await page.locator(".site-header").boundingBox();
      assert.ok(box.y >= header.height && box.y < header.height + 24);
      assert.ok(box.y + box.height <= 720);
      await sidebar.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      const apply = await sidebar.locator("button[type=submit]").boundingBox();
      assert.ok(apply.y + apply.height <= box.y + box.height);
      const percentages = async () =>
        (await page.locator(".catalogue-grid .discount").allTextContents()).map(
          (label) => Number(label.replace(/\D/g, "")),
        );
      const first = await percentages();
      await button(/^Далее$/).click();
      await ready(
        (params) =>
          params.get("sort") === "discount" && params.get("page") === "1",
      );
      const all = first.concat(await percentages());
      assert.ok(all.length > first.length && first.length > 0);
      assert.deepEqual(
        all,
        [...all].sort((a, b) => b - a),
      );
      await button(/^До 1 000/).click();
      await ready(
        (params) =>
          params.get("max") === "1000" &&
          params.get("sort") === "discount" &&
          !params.has("page"),
      );
      const max = page.getByRole("spinbutton", { name: "До, ₸" });
      assert.equal(await max.inputValue(), "1000");
      assert.equal(
        await page
          .getByRole("slider", { name: "Максимальная цена" })
          .getAttribute("aria-valuenow"),
        "1000",
      );
      await button(/^до 2\s000/).click();
      assert.equal(await max.inputValue(), "2000");
      assert.equal(new URL(page.url()).searchParams.get("max"), "1000");
      await button(/^Применить$/).click();
      await ready((params) => params.get("max") === "2000");
      await button(/^Успейте забрать/).click();
      await ready(
        (params) =>
          params.get("soon") === "true" && params.get("max") === "2000",
      );
      assert.equal(
        await page.getByRole("checkbox", { name: /Закончатся/ }).isChecked(),
        true,
      );
      await button(/^Сбросить$/).click();
      await ready((params) => !params.size);
      await page.keyboard.press("Control+k");
      const input = page.locator("#catalogue-search input");
      assert.ok(await input.evaluate((el) => el === document.activeElement));
      await input.fill("круассан");
      await page.locator(".command-offer").first().waitFor();
      await page.keyboard.press("Enter");
      await ready((params) =>
        params.get("q")?.toLowerCase().includes("круассан"),
      );
      assert.match(
        await page.locator(".catalogue-grid h3").first().innerText(),
        /круассан/i,
      );
    } finally {
      await browser.close();
    }
  },
);
