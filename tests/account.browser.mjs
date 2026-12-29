import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";
const origin = process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3125";
const output = "output/playwright/account";
mkdirSync(output, { recursive: true });
const now = Date.now();
const start = new Date(now - 3600000).toISOString();
const end = new Date(now + 3600000).toISOString();
const offers = JSON.parse(
  readFileSync("backend/src/main/resources/demo-offers.json", "utf8"),
)
  .slice(0, 3)
  .map((offer) => ({ ...offer, pickupStartsAt: start, endsAt: end }));
const code = "abcdefghijklmnopqrstuv";

test(
  "account responsive master-detail, snapshots, cancellation, favorites and settings",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let signedIn = true;
    let failed = false;
    let cancels = 0;
    const reservation = (index, status, deadline = end) => ({
      id: `248bb27e-e25c-4a7d-8e35-${String(index).padStart(12, "0")}`,
      offerId: offers[index % 3].id,
      title: index < 2 ? offers[index].title : "Заказ из истории " + index,
      venue: offers[index % 3].venue,
      address: offers[index % 3].address,
      quantity: 2,
      unitPrice: 745,
      totalPrice: 1490,
      quantityLeft: 2,
      createdAt: start,
      pickupStartsAt: start,
      endsAt: deadline,
      status,
      requiresPickupCode: true,
      pickupInstructions: "Покажите код у стойки выдачи.",
    });
    let items = [
      reservation(0, "ACTIVE"),
      ...Array.from({ length: 19 }, (_, i) =>
        reservation(
          i + 2,
          ["PICKED_UP", "CANCELLED", "EXPIRED", "NO_SHOW"][i % 4],
        ),
      ),
      reservation(1, "ACTIVE", new Date(now + 1800000).toISOString()),
    ];
    await page.route("**/api/auth/session", (route) =>
      route.fulfill({
        json: {
          customer: signedIn
            ? { id: "account-test", firstName: "Рахман" }
            : null,
          expiresIn: 600,
        },
      }),
    );
    await page.route("**/api/auth/v2/reservations?**", (route) => {
      if (failed)
        return route.fulfill({ status: 503, json: { title: "Unavailable" } });
      const number = Number(
        new URL(route.request().url()).searchParams.get("page"),
      );
      return route.fulfill({
        json: {
          items: items.slice(number * 20, number * 20 + 20),
          page: number,
          size: 20,
          totalElements: items.length,
        },
      });
    });
    await page.route("**/api/v2/offers?**", (route) => {
      const ids = new URL(route.request().url()).searchParams
        .get("ids")
        ?.split(",");
      const selected = ids
        ? offers.filter((offer) => ids.includes(offer.id))
        : offers;
      return route.fulfill({
        json: {
          items: selected,
          page: 0,
          size: 100,
          totalElements: selected.length,
          categoryCounts: {
            all: 3,
            ready: 0,
            bakery: 3,
            fruits: 0,
            dairy: 0,
            meat: 0,
            groceries: 0,
            drinks: 0,
          },
          districts: [],
        },
      });
    });
    await page.route("**/api/auth/reservations/*/pickup-code", (route) =>
      route.fulfill({ json: { code } }),
    );
    await page.route("**/api/auth/reservations/*/cancel", (route) => {
      cancels++;
      const id = route.request().url().split("/").at(-2);
      items = items.map((item) =>
        item.id === id ? { ...item, status: "CANCELLED" } : item,
      );
      return route.fulfill({ json: items.find((item) => item.id === id) });
    });
    await page.addInitScript(() => {
      localStorage.setItem("damtap-favorites", '["1","2","missing"]');
      localStorage.setItem("damtap-search-history", '["выпечка"]');
    });
    for (const width of [375, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(origin + "/account");
      await page.getByRole("link", { name: "Открыть бронь" }).waitFor();
      assert.equal(
        await page.getByRole("link", { name: "Перейти в кабинет" }).count(),
        0,
      );
      await page.locator(".offer-card").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({
        path: `${output}/overview-${width}.png`,
        fullPage: true,
      });
      await page
        .getByRole("navigation", { name: "Разделы аккаунта" })
        .getByRole("link", { name: "Бронирования" })
        .click();
      await page.getByRole("tab", { name: "Активные (2)" }).waitFor();
      const cards = page.getByRole("tabpanel").getByRole("listitem");
      assert.match(
        await cards.first().textContent(),
        new RegExp(offers[1].title),
      );
      await page.screenshot({
        path: `${output}/reservations-${width}.png`,
        fullPage: true,
      });
      await cards.first().getByRole("link").click();
      await page
        .getByRole("heading", { name: "Детали бронирования" })
        .waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({
        path: `${output}/details-${width}.png`,
        fullPage: true,
      });
    }
    await page.getByRole("button", { name: "Получить код выдачи" }).click();
    await page.getByText(code, { exact: true }).waitFor();
    await page.getByRole("button", { name: "Скопировать код" }).click();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      code,
    );
    await page.getByRole("button", { name: "Отменить бронирование" }).click();
    assert.equal(cancels, 0);
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Отменить бронирование" }).click();
    await page.getByRole("button", { name: "Подтвердить отмену" }).click();
    await page.getByRole("tab", { name: "Активные (1)" }).waitFor();
    assert.equal(cancels, 1);
    assert.equal(await page.getByText(code, { exact: true }).count(), 0);
    await page.getByRole("tab", { name: "История" }).click();
    await page
      .getByRole("tabpanel")
      .getByText("Получено", { exact: true })
      .first()
      .waitFor();
    await page.getByRole("tab", { name: "История" }).focus();
    await page.keyboard.press("ArrowLeft");
    assert.equal(
      await page
        .getByRole("tab", { name: "Активные (1)" })
        .getAttribute("aria-selected"),
      "true",
    );
    await page.goto(origin + "/account/settings");
    await page.getByRole("button", { name: "Очистить историю поиска" }).click();
    await page.getByText("История поиска пуста.").waitFor();
    await page.goto(origin + "/account/favorites");
    await page.locator(".offer-card").first().waitFor();
    await page
      .locator(".offer-card")
      .first()
      .getByRole("button", { name: /Убрать из избранного/ })
      .click();
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem("damtap-favorites")).length === 2,
    );
    await page.getByText("Архив избранного", { exact: false }).click();
    await page.getByText("Предложение недоступно", { exact: true }).waitFor();
    items = [];
    await page.goto(origin + "/account/reservations");
    await page
      .getByRole("heading", { name: "Нет предстоящих самовывозов" })
      .waitFor();
    failed = true;
    await page.reload();
    await page
      .getByRole("alert")
      .filter({ hasText: "Не удалось обновить" })
      .waitFor();
    failed = false;
    await page.getByRole("button", { name: "Повторить" }).click();
    await page
      .getByRole("heading", { name: "Нет предстоящих самовывозов" })
      .waitFor();
    signedIn = false;
    await page.reload();
    await page.waitForURL("**/auth/login?next=reservations");
    assert.deepEqual(errors, []);
  },
);
