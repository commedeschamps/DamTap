import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

test("journey shows every step in order and keeps its catalogue and homepage links", async () => {
  const browser = await chromium.launch({
    channel: process.env.DAMTAP_BROWSER_CHANNEL,
  });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const origin = process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3100";
    await page.goto(origin);
    const section = page.getByRole("region", { name: "Как работает DamTap?" });
    const list = section.getByRole("list");
    const next = section.getByRole("link", { name: "Смотреть предложения" });
    const steps = list.getByRole("listitem");
    assert.equal(await steps.count(), 3);
    assert.equal(await next.getAttribute("href"), "/offers");

    for (const width of [1440, 1024, 1023, 768, 767, 360]) {
      await page.setViewportSize({ width, height: 920 });
      for (const step of await steps.all()) {
        assert.ok(await step.getByRole("heading").isVisible());
      }
      const [first, second, third] = await Promise.all(
        (await steps.all()).map((step) => step.boundingBox()),
      );
      if (width < 768) {
        assert.ok(first.y + first.height <= second.y);
        assert.ok(second.y + second.height <= third.y);
      } else {
        assert.ok(first.x + first.width <= second.x);
        assert.ok(second.x + second.width <= third.x);
      }
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      assert.ok(scrollWidth <= width, `Horizontal overflow at ${width}px`);
    }

    for (const index of [0, 2]) {
      const step = steps.nth(index);
      await step.scrollIntoViewIfNeeded();
      const image = step.getByRole("img");
      await image.waitFor();
      assert.ok(
        await image.evaluate(async (photo) => {
          await photo.decode();
          return photo.naturalWidth > 0 && photo.loading === "lazy";
        }),
      );
    }

    await section.getByRole("heading", { level: 2 }).focus();
    await page.keyboard.press("Tab");
    assert.ok(await next.evaluate((link) => link === document.activeElement));
    await page.keyboard.press("Enter");
    await page.waitForURL("**/offers");

    await page.goto(origin);
    const banner = page.locator("#business");
    await banner.getByRole("link", { name: "Как это работает" }).click();
    await page.waitForURL("**/#how-it-works");
    assert.ok(await section.isVisible());
  } finally {
    await browser.close();
  }
});
