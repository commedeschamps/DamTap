import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3100";
const heroSelector = '.hero [aria-roledescription="Карусель"]';

test(
  "featured deals rotate, pause and clean up without moving the hero",
  { timeout: 60000 },
  async () => {
    const browser = await chromium.launch({
      channel: process.env.DAMTAP_BROWSER_CHANNEL,
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 940 },
      reducedMotion: "no-preference",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    try {
      const catalogue = await fetch(
        origin + "/api/v2/offers?page=0&size=100",
      ).then((response) => response.json());
      const expected = catalogue.items
        .filter(
          (item) =>
            item.price < item.oldPrice &&
            item.quantityLeft > 0 &&
            Date.parse(item.endsAt) > Date.now(),
        )
        .sort(
          (a, b) =>
            a.price / a.oldPrice - b.price / b.oldPrice ||
            Date.parse(a.endsAt) - Date.parse(b.endsAt),
        )
        .slice(0, 5);
      await page.clock.install();
      await page.addInitScript(() => {
        const set = window.setTimeout.bind(window);
        const clear = window.clearTimeout.bind(window);
        const timers = new Set();
        window.carouselTimers = timers;
        window.setTimeout = (fn, delay, ...args) => {
          if (delay !== 5000 || typeof fn !== "function")
            return set(fn, delay, ...args);
          const id = set(() => {
            timers.delete(id);
            fn(...args);
          }, delay);
          timers.add(id);
          return id;
        };
        window.clearTimeout = (id) => {
          timers.delete(id);
          clear(id);
        };
      });
      await page.goto(origin);
      const carousel = page.locator(heroSelector);
      const pause = carousel.getByRole("button", {
        name: "Приостановить автопрокрутку",
      });
      await pause.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const active = carousel.getByRole("article");
      const at = async (i) => {
        await carousel
          .locator(
            `[aria-current="true"][aria-label^="Показать блюдо ${i + 1}:"]`,
          )
          .waitFor({ timeout: 2000 });
        assert.equal(
          await active.getByRole("heading").textContent(),
          expected[i].title,
        );
        assert.equal(
          await active
            .getByRole("link", { name: "Подробнее о блюде" })
            .getAttribute("href"),
          "/offers/" + expected[i].id,
        );
      };
      const tick = async (ms) => {
        await page.clock.fastForward(ms);
        await page.waitForTimeout(50);
      };
      const timers = () => page.evaluate(() => window.carouselTimers.size);
      const dimensions = async () => [
        await page.locator(".hero").boundingBox(),
        (await active.boundingBox()).height,
      ];
      await at(0);
      const initial = await dimensions();
      await page.screenshot({ path: "output/playwright/carousel-desktop.png" });
      for (const i of [1, 2, 3, 4, 0]) {
        await tick(5000);
        await at(i);
        assert.deepEqual(await dimensions(), initial);
      }
      await carousel.hover();
      await tick(6000);
      await at(0);
      await carousel.getByRole("button", { name: "Следующее блюдо" }).click();
      await at(1);
      await page.mouse.move(0, 0);
      await tick(4000);
      await at(1);
      await tick(1100);
      await at(2);
      await pause.click();
      await page.mouse.move(0, 0);
      await tick(6000);
      await at(2);
      await carousel
        .getByRole("button", { name: "Возобновить автопрокрутку" })
        .click();
      await page.mouse.move(0, 0);
      await page.keyboard.press("Tab");
      await tick(6000);
      await at(2);
      await page.keyboard.press("ArrowLeft");
      await at(1);
      await page.locator("#food-search").focus();
      await tick(5100);
      await at(2);
      const visibility = (hidden) =>
        page.evaluate((value) => {
          Object.defineProperty(document, "hidden", {
            configurable: true,
            value,
          });
          Object.defineProperty(document, "visibilityState", {
            configurable: true,
            value: value ? "hidden" : "visible",
          });
          document.dispatchEvent(new Event("visibilitychange"));
        }, hidden);
      await visibility(true);
      await tick(6000);
      await at(2);
      await visibility(false);
      await tick(5100);
      await at(3);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await pause.waitFor({ state: "hidden" });
      await tick(6000);
      await at(3);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await pause.waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      await carousel.scrollIntoViewIfNeeded();
      await page.screenshot({ path: "output/playwright/carousel-mobile.png" });
      const bounds = await carousel.boundingBox();
      const cdp = await page.context().newCDPSession(page);
      for (const x of [310, 240, 160, 80, 0]) {
        await cdp.send("Input.dispatchTouchEvent", {
          type: x === 310 ? "touchStart" : x ? "touchMove" : "touchEnd",
          touchPoints: x ? [{ x, y: bounds.y + 70 }] : [],
        });
      }
      await at(4);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(100);
      assert.equal(await timers(), 1);
      await page.locator('.hero a[href*="nearby"]').click();
      await page.locator(".catalogue-page").waitFor();
      await page.waitForFunction(() => window.carouselTimers.size === 0, null, {
        timeout: 1500,
      });
      await tick(5100);
      assert.equal(await timers(), 0);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  },
);

test("catalogue refresh updates prices, removes unavailable slides and handles zero or one offer", async () => {
  const browser = await chromium.launch({
    channel: process.env.DAMTAP_BROWSER_CHANNEL,
  });
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  try {
    const data = await fetch(origin + "/api/v2/offers?page=0&size=100").then(
      (response) => response.json(),
    );
    await page.clock.install();
    await page.goto(origin);
    const hero = page.locator(".hero");
    const dots = hero.getByRole("button", { name: /^Показать блюдо/ });
    const active = hero.getByRole("article");
    const pause = hero.getByRole("button", {
      name: "Приостановить автопрокрутку",
    });
    await pause.waitFor();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await pause.waitFor({ state: "hidden" });
    const items = data.items
      .slice(0, 4)
      .map((item, i) => ({ ...item, oldPrice: 1000, price: 900 - i * 100 }));
    let failure = false;
    await page.route("**/api/v2/offers?**", (route) =>
      route.fulfill(
        failure
          ? { status: 500, json: {} }
          : { json: { ...data, items, totalElements: items.length } },
      ),
    );
    const refresh = async () => {
      const response = page.waitForResponse(
        (res) => res.url().includes("/api/v2/offers?"),
        { timeout: 4000 },
      );
      await page.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await response;
    };
    const check = async (count, title) => {
      await active
        .getByRole("heading", { name: title, exact: true })
        .waitFor({ timeout: 4000 });
      assert.equal(await dots.count(), count > 1 ? count : 0);
    };
    await refresh();
    await check(4, items[3].title);
    items[0].price = 250;
    items[2].quantityLeft = 0;
    items[0].endsAt = new Date(
      (await page.evaluate(() => Date.now())) + 3000,
    ).toISOString();
    items[0].pickupStartsAt = new Date(
      Date.parse(items[0].endsAt) - 60000,
    ).toISOString();
    await refresh();
    await check(3, items[0].title);
    assert.match(await active.innerText(), /250 ₸/);
    await page.clock.fastForward(3500);
    await check(2, items[3].title);
    items[3].price = items[3].oldPrice;
    await refresh();
    await check(1, items[1].title);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.fastForward(6000);
    assert.equal(
      await hero.getByRole("button", { name: "Следующее блюдо" }).count(),
      0,
    );
    assert.equal(
      await active.getByRole("heading").textContent(),
      items[1].title,
    );
    items.length = 0;
    await refresh();
    await hero.getByText("Пока всё разобрали").waitFor();
    failure = true;
    await refresh();
    await hero.getByText("Не удалось обновить предложения").waitFor();
    assert.equal(await active.count(), 0);
  } finally {
    await browser.close();
  }
});
