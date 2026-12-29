import { chooseOption } from "./select-option.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.DAMTAP_TEST_URL;
const backend = process.env.DAMTAP_BACKEND_TEST_URL;
async function ready(page) {
  await page.waitForFunction(
    () =>
      document.querySelector("main#main")?.getAttribute("aria-busy") !== "true",
  );
}

test(
  "nearby uses explicit browser permission and actual SQL distances without persisting position",
  { timeout: 90000 },
  async () => {
    // Synthetic venue and visitor coordinates are confined to this disposable browser-test DB/context.
    const ids = [];
    for (const [title, longitude] of [
      ["Близко", 0.005],
      ["Дальше", 0.02],
      ["В пяти км", 0.04],
      ["Неизвестно", null],
    ]) {
      const response = await fetch(`${backend}/api/admin/offers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": process.env.DAMTAP_TEST_ADMIN_KEY,
        },
        body: JSON.stringify({
          title: `GEO TEST ${title}`,
          venue: "Тестовое заведение",
          category: "ready",
          district: "Тестовый район",
          address: "Тестовый адрес",
          image: "/images/food/chicken-quinoa-bowl.webp",
          distanceKm: 999,
          price: 750,
          oldPrice: 1500,
          quantityLeft: 2,
          pickupStartsAt: new Date(Date.now() - 60000).toISOString(),
          endsAt: new Date(Date.now() + 3600000).toISOString(),
          pickupInstructions: "Тестовая выдача",
          allergens: [],
          latitude: longitude === null ? null : 0,
          longitude,
        }),
      });
      assert.equal(response.status, 201);
      ids.push((await response.json()).id);
    }
    const browser = await chromium.launch({
      channel: process.env.DAMTAP_BROWSER_CHANNEL,
    });
    const context = await browser.newContext({
      geolocation: { latitude: 0, longitude: 0 },
      permissions: ["geolocation"],
      reducedMotion: "reduce",
    });
    await context.addInitScript(() => {
      window.geoRequests = 0;
      const original = navigator.geolocation.getCurrentPosition.bind(
        navigator.geolocation,
      );
      navigator.geolocation.getCurrentPosition = (...args) => {
        window.geoRequests++;
        return original(...args);
      };
    });
    const page = await context.newPage();
    try {
      const requests = [];
      page.on("request", (request) => {
        if (request.url().includes("/api/v2/offers?")) requests.push(request);
      });
      await page.goto(`${origin}/offers?q=GEO%20TEST`);
      await page.locator(".catalogue-grid .offer-card").first().waitFor();
      assert.equal(await page.evaluate(() => window.geoRequests), 0);
      await page
        .getByRole("button", { name: "Рядом со мной", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Применить", exact: true })
        .click();
      await page.waitForURL((url) => url.searchParams.get("nearby") === "true");
      assert.equal(
        await page
          .locator(".catalogue-sidebar .nearby-toggle")
          .getAttribute("aria-pressed"),
        "true",
      );
      await ready(page);
      assert.equal(
        await page.locator(".catalogue-grid .offer-card").count(),
        2,
      );
      await page
        .getByRole("combobox", { name: /^Сортировка/ })
        .filter({ visible: true })
        .click();
      await page.getByRole("option", { name: /Ближе ко мне/ }).click();
      await page.waitForURL(
        (url) => url.searchParams.get("sort") === "distance",
      );
      await ready(page);
      assert.match(
        await page.locator(".catalogue-grid h3").first().innerText(),
        /Близко/,
      );
      assert.match(
        await page
          .locator(".catalogue-grid .card-distance")
          .first()
          .innerText(),
        /0,6 км/,
      );
      assert.match(
        await page.locator(".nearby-coverage").innerText(),
        /без координат не показаны: 1/,
      );
      await chooseOption(
        page,
        page.getByRole("combobox", { name: "Радиус поиска", exact: true }),
        "1 км",
      );
      await page
        .getByRole("button", { name: "Применить", exact: true })
        .click();
      await page.waitForURL((url) => url.searchParams.get("radius") === "1");
      await ready(page);
      assert.equal(
        await page.locator(".catalogue-grid .offer-card").count(),
        1,
      );
      await chooseOption(
        page,
        page.getByRole("combobox", { name: "Радиус поиска", exact: true }),
        "5 км",
      );
      await page
        .getByRole("button", { name: "Применить", exact: true })
        .click();
      await page.waitForURL((url) => url.searchParams.get("radius") === "5");
      await ready(page);
      assert.equal(
        await page.locator(".catalogue-grid .offer-card").count(),
        3,
      );
      await page.screenshot({
        path: "output/playwright/catalogue-nearby-desktop.png",
        fullPage: false,
      });
      for (const request of requests) {
        const params = new URL(request.url()).searchParams;
        assert.equal(params.has("latitude"), false);
        assert.equal(params.has("longitude"), false);
      }
      assert.equal(
        requests
          .filter(
            (request) =>
              new URL(request.url()).searchParams.get("nearby") === "true",
          )
          .every(
            (request) =>
              request.headers()["x-user-latitude"] === "0" &&
              request.headers()["x-user-longitude"] === "0",
          ),
        true,
      );
      assert.equal(
        await page.evaluate(() =>
          JSON.stringify({ ...localStorage, ...sessionStorage }).includes(
            "latitude",
          ),
        ),
        false,
      );
      await page
        .getByRole("button", {
          name: "Убрать фильтр: В радиусе 5 км",
          exact: true,
        })
        .click();
      await page.waitForURL((url) => !url.searchParams.has("nearby"));
      await ready(page);
      assert.equal(
        await page.locator(".catalogue-grid .offer-card").count(),
        4,
      );
      assert.equal(new URL(page.url()).searchParams.has("sort"), false);
      const localCollection = page.getByRole("button", {
        name: /^Рядом с вами/,
      });
      await localCollection.click();
      await page.waitForURL((url) => url.searchParams.has("nearby"));
      await ready(page);
      assert.equal(await localCollection.getAttribute("aria-pressed"), "true");
      assert.equal(
        await page.locator(".catalogue-grid .card-distance").count(),
        2,
      );
      await localCollection.click();
      await page.waitForURL((url) => !url.searchParams.has("nearby"));
      await ready(page);
      assert.equal(await localCollection.getAttribute("aria-pressed"), "false");
      const toggle = page.locator(".catalogue-sidebar .nearby-toggle");
      await toggle.click();
      await page.getByLabel("Радиус поиска").waitFor();
      assert.equal(await toggle.getAttribute("aria-pressed"), "false");
      await page
        .getByRole("button", { name: "Применить", exact: true })
        .click();
      await page.waitForURL((url) => url.searchParams.has("nearby"));
      await ready(page);
      await toggle.click();
      await page
        .getByRole("button", { name: "Применить", exact: true })
        .click();
      await page.waitForURL((url) => !url.searchParams.has("nearby"));
      await ready(page);
      assert.equal(await toggle.getAttribute("aria-pressed"), "false");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("button", { name: /^Фильтры/ }).click();
      const sheet = page.getByRole("dialog", { name: "Фильтры", exact: true });
      await sheet
        .getByRole("button", { name: "Рядом со мной", exact: true })
        .click();
      await chooseOption(
        page,
        sheet.getByRole("combobox", { name: "Радиус поиска", exact: true }),
        "1 км",
      );
      assert.equal(
        new URL(page.url()).searchParams.has("nearby"),
        false,
        "sheet stages nearby until apply",
      );
      await sheet
        .getByRole("button", { name: "Применить фильтры", exact: true })
        .click();
      await sheet.waitFor({ state: "hidden" });
      await page.waitForURL((url) => url.searchParams.get("nearby") === "true");
      await ready(page);
      assert.equal(
        await page.locator(".catalogue-grid .offer-card").count(),
        1,
      );
      await page.screenshot({
        path: "output/playwright/catalogue-nearby-mobile.png",
      });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`${origin}/offers?nearby=true`);
      await page
        .getByRole("heading", { name: "Найдём предложения рядом" })
        .waitFor();
      assert.equal(
        await page.evaluate(() => window.geoRequests),
        0,
        "reload never asks permission implicitly",
      );
      assert.equal(
        await page.locator(".catalogue-grid").count(),
        0,
        "no global results presented as nearby",
      );
      // Real Chromium permission denial, without fabricating a successful position.
      const cdp = await context.newCDPSession(page);
      const { targetInfo } = await cdp.send("Target.getTargetInfo");
      await cdp.send("Browser.setPermission", {
        permission: { name: "geolocation" },
        setting: "denied",
        origin,
        browserContextId: targetInfo.browserContextId,
      });
      await page
        .getByRole("button", { name: "Рядом со мной", exact: true })
        .click();
      await page
        .getByRole("alert")
        .filter({ hasText: "Доступ к геолокации запрещён" })
        .waitFor();
      assert.equal(await page.locator(".catalogue-grid").count(), 0);
      await page.getByRole("button", { name: "Сбросить", exact: true }).click();
      await page.waitForURL((url) => !url.searchParams.has("nearby"));
      await page.locator(".catalogue-grid .offer-card").first().waitFor();
      for (const [kind, message] of [
        ["unsupported", "Геолокация недоступна"],
        ["unavailable", "Местоположение недоступно"],
        ["timeout", "Не удалось определить местоположение вовремя"],
      ]) {
        const failure = await browser.newContext();
        await failure.addInitScript((kind) => {
          Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value:
              kind === "unsupported"
                ? undefined
                : {
                    getCurrentPosition: (_success, fail) =>
                      fail({ code: kind === "timeout" ? 3 : 2 }),
                  },
          });
        }, kind);
        const failedPage = await failure.newPage();
        await failedPage.goto(`${origin}/offers`);
        await failedPage
          .getByRole("button", { name: "Рядом со мной", exact: true })
          .click();
        await failedPage
          .getByRole("alert")
          .filter({ hasText: message })
          .waitFor();
        assert.equal(
          new URL(failedPage.url()).searchParams.has("nearby"),
          false,
        );
        await failure.close();
      }
    } finally {
      await context.close();
      await browser.close();
    }
  },
);
