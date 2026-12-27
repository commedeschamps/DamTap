import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

test("journey cycles independently, pauses, accepts swipe and keyboard, keeps its size and business anchors", async () => {
  const browser = await chromium.launch({
    channel: process.env.DAMTAP_BROWSER_CHANNEL,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 920 },
      reducedMotion: "no-preference",
    });
    await page.clock.install();
    await page.goto(process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3100");
    const section = page.locator("#how-it-works");
    await section.locator("ol").waitFor();
    await section.scrollIntoViewIfNeeded();
    await section.getByRole("img").nth(2).waitFor();
    assert.equal(await section.getByRole("listitem").count(), 3);
    assert.equal(await section.getByRole("img").count(), 3);
    await page.setViewportSize({ width: 1100, height: 920 });
    const pause = section.getByRole("button", {
      name: "Приостановить показ шагов",
    });
    await pause.waitFor();
    await section.scrollIntoViewIfNeeded();
    // IntersectionObserver starts the timer only once the slide is in view.
    await section.locator('[aria-live="off"]').waitFor({ state: "attached" });
    await page.evaluate(() => document.fonts.ready);
    const at = async (n) => {
      await section
        .locator(`[aria-current="step"][aria-label^="Шаг ${n}."]`)
        .waitFor({ timeout: 2000 });
      assert.equal(await section.getByRole("article").count(), 1);
      assert.equal(
        await section.getByRole("link").getAttribute("href"),
        "/offers",
      );
    };
    const tick = async (ms) => {
      await page.clock.fastForward(ms);
      await page.waitForTimeout(60);
    };
    const height = async () => (await section.boundingBox()).height;
    const start = await height();
    await at(1);
    for (const i of [2, 3, 1]) {
      await tick(8000);
      await at(i);
      assert.equal(await height(), start);
    }
    await section.hover();
    await tick(8100);
    await at(1);
    await section.getByRole("button", { name: "Следующий шаг" }).click();
    await page.mouse.move(0, 0);
    await tick(8100);
    await at(2);
    await page.keyboard.press("ArrowRight");
    await at(3);
    await section.getByRole("button", { name: "Предыдущий шаг" }).click();
    await at(2);
    await section.getByRole("button", { name: "Перейти к шагу 1" }).click();
    await at(1);
    await section.getByRole("button", { name: /Шаг 3\./ }).click();
    await at(3);
    await pause.click();
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.activeElement.blur());
    await tick(8100);
    await at(3);
    await section
      .getByRole("button", { name: "Продолжить показ шагов" })
      .click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await pause.waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 360, height: 800 });
    await section.scrollIntoViewIfNeeded();
    const mobileHeight = await height();
    const bounds = await section.getByRole("img").boundingBox();
    const cdp = await page.context().newCDPSession(page);
    for (const x of [280, 210, 140, 80, 0]) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: x === 280 ? "touchStart" : x ? "touchMove" : "touchEnd",
        touchPoints: x ? [{ x, y: bounds.y + bounds.height / 2 }] : [],
      });
    }
    await at(1);
    await tick(8100);
    await at(1);
    assert.equal(await height(), mobileHeight);
    const banner = page.locator("#business");
    await banner.getByRole("button", { name: "Условия подключения" }).click();
    await page
      .getByRole("dialog")
      .getByText(/после включения входа/)
      .waitFor();
    await page.keyboard.press("Escape");
    await banner.getByRole("link").click();
    await page.waitForURL("**/#how-it-works");
  } finally {
    await browser.close();
  }
});
