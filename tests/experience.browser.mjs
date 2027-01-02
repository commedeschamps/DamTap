import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3123";

test("mobile catalogue keeps cards and recovers from a failed refresh", async (t) => {
  const browser = await chromium.launch({
    channel: process.env.DAMTAP_BROWSER_CHANNEL,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(6500);
  await page.goto(origin + "/offers", { waitUntil: "networkidle" });
  const card = page.locator(".catalogue-grid .offer-card").first();
  await card.waitFor();
  const node = await card.elementHandle();
  const api = "**/api/v2/offers?**";
  await page.route(api, (route) => route.fulfill({ status: 503, json: {} }), {
    times: 2,
  });
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  const warning = page.locator(".catalogue-refresh-error");
  await warning.waitFor();
  assert.ok(await node.evaluate((el) => el.isConnected));
  await warning.getByRole("button", { name: "Повторить" }).click();
  await warning.waitFor({ state: "hidden" });
  assert.ok(await node.evaluate((el) => el.isConnected));

  // Verify the deferred drawer chunk is fetched on activation.
  const script = page.waitForRequest(
    (req) =>
      req.resourceType() === "script" &&
      req.url().includes("/_next/static/chunks/"),
  );
  const filters = page.locator(".mobile-filter-trigger");
  await filters.click();
  await script;
  await page.locator(".vaul-filter-drawer").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".mobile-filter-trigger:focus").waitFor();

  const input = page.locator("#catalogue-search input");
  const suggestion = (request) =>
    new URL(request.url()).searchParams.get("size") === "4";
  const first = page.waitForRequest(suggestion);
  await page.route(api, async (route) => {
    const request = route.request();
    if (!suggestion(request)) return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  await input.fill("кру");
  const pending = await first;
  const aborted = page.waitForEvent("requestfailed", (req) => req === pending);
  await input.press("Escape");
  await aborted;
  assert.equal(await input.getAttribute("aria-expanded"), "false");
});

test("only active featured photo loads with reduced motion and failed photos keep a fallback", async (t) => {
  const browser = await chromium.launch({
    channel: process.env.DAMTAP_BROWSER_CHANNEL,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(6500);
  await page.goto(origin);
  const carousel = page.locator('.hero [aria-roledescription="Карусель"]');
  await carousel.locator("article img").first().waitFor();
  assert.equal(await carousel.locator("article img").count(), 1);
  const href = await carousel
    .getByRole("link", { name: "Подробнее о блюде" })
    .getAttribute("href");
  await page.route("**/_next/image?**", (route) => route.abort());
  await page.goto(origin + href);
  await page.locator(".detail-photo .photo-unavailable").waitFor();
  assert.ok(await page.getByRole("heading", { level: 1 }).isVisible());
});

test("rapid category changes cancel the old response and back restores the selected card", async (t) => {
  const browser = await chromium.launch({
    channel: process.env.DAMTAP_BROWSER_CHANNEL,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(8000);
  await page.goto(origin + "/offers", { waitUntil: "networkidle" });
  const rail = page.getByRole("navigation", { name: "Категории предложений" });
  const bakery = (req) =>
    new URL(req.url()).searchParams.get("category") === "bakery";
  const delayed = Promise.withResolvers();
  await page.route("**/api/v2/offers?**", async (route) => {
    if (bakery(route.request())) await delayed.promise;
    await route.continue();
  });
  const started = page.waitForRequest(bakery);
  await rail.getByRole("button", { name: /^Выпечка/ }).click();
  const first = await started;
  const aborted = page.waitForEvent(
    "requestfailed",
    (request) => request === first,
  );
  try {
    await rail.getByRole("button", { name: /^Напитки/ }).click();
    await page.waitForURL(
      (url) => url.searchParams.get("category") === "drinks",
    );
    await page.locator(".catalogue-grid .offer-card").first().waitFor();
    await aborted;
  } finally {
    delayed.resolve();
  }
  assert.equal(
    await rail
      .getByRole("button", { name: /^Напитки/ })
      .getAttribute("aria-pressed"),
    "true",
  );
  await rail.getByRole("button", { name: /^Все предложения/ }).click();
  const card = page.locator(".catalogue-grid .offer-card").nth(6);
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const y = await page.evaluate(() => window.scrollY);
  assert.ok(y > 844);
  await card.locator(".offer-open").click();
  await page.locator(".detail-summary").waitFor();
  await page.goBack();
  await card.waitFor();
  await page.waitForFunction(
    (previous) => Math.abs(window.scrollY - previous) < 4,
    y,
  );
});

test("guest heart remains distinct when printed without backgrounds and after reload", async (t) => {
  const browser = await chromium.launch({
    channel: process.env.DAMTAP_BROWSER_CHANNEL,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto(origin + "/offers", { waitUntil: "networkidle" });
  const heart = page.locator(".offer-favorite").first();
  await heart.click();
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await heart.getAttribute("aria-pressed"), "true");
  for (const media of ["screen", "print"]) {
    await page.emulateMedia({ media });
    const [fill, stroke, background] = await heart.evaluate((el) => {
      const icon = getComputedStyle(el.querySelector("svg"));
      return [icon.fill, icon.stroke, getComputedStyle(el).backgroundColor];
    });
    assert.equal(fill, stroke);
    assert.notEqual(fill, "none");
    assert.notEqual(fill, background);
    assert.notEqual(fill, "rgb(255, 255, 255)");
  }
});
