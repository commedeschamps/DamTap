import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.DAMTAP_TEST_URL;
const backend = process.env.DAMTAP_BACKEND_TEST_URL;
test(
  "actual Spring catalogue/detail contract and client freshness/failure boundaries",
  { timeout: 90000 },
  async () => {
    const actual = await fetch(
      `${backend}/api/v2/offers?size=1&sort=price`,
    ).then((response) => response.json());
    assert.equal(actual.items.length, 1);
    assert.equal(actual.totalElements, 20);
    const offer = actual.items[0];
    const browser = await chromium.launch({
      channel: process.env.DAMTAP_BROWSER_CHANNEL,
    });
    const page = await browser.newPage();
    await page.clock.install();
    try {
      await page.goto(`${origin}/offers?sort=price`);
      await page.locator(".catalogue-grid").waitFor();
      assert.match(
        await page.locator(".catalogue-grid h3 a").first().innerText(),
        new RegExp(offer.title),
      );
      await page.goto(`${origin}/offers/${offer.id}`);
      await page.locator(".detail-summary").waitFor();
      assert.equal(
        await page.locator(".detail-summary h1").innerText(),
        offer.title,
      );
      assert.match(
        await page.locator(".detail-price-row strong").innerText(),
        new RegExp(String(offer.price)),
      );
      assert.equal(
        (await page.goto(`${origin}/offers/missing-id`)).status(),
        404,
      );
      await page.goto(`${origin}/offers`);
      await page.locator(".catalogue-grid").waitFor();
      // Test the browser trust boundary without pretending this is a real backend update.
      const endsAt = new Date(Date.now() + 2100000).toISOString();
      let requests = 0;
      await page.route("**/api/v2/offers?**", async (route) => {
        requests++;
        await route.fulfill({
          json: {
            ...actual,
            page: 0,
            size: 12,
            items: [
              {
                ...offer,
                title: "Обновлённая цена сервера",
                price: 450,
                quantityLeft: 1,
                pickupStartsAt: new Date(Date.now() - 120000).toISOString(),
                endsAt,
              },
            ],
          },
        });
      });
      await page
        .getByRole("spinbutton", { name: "До, ₸", exact: true })
        .fill("1500");
      await page
        .getByRole("button", { name: "Применить", exact: true })
        .click();
      await page
        .getByRole("heading", { name: "Обновлённая цена сервера", exact: true })
        .waitFor();
      assert.match(
        await page.locator(".catalogue-grid .prices strong").innerText(),
        /450/,
      );
      assert.match(
        await page.locator(".catalogue-grid .card-stock").innerText(),
        /1/,
      );
      const card = page.locator(".catalogue-grid .offer-card");
      const before = await card.boundingBox();
      assert.match(await card.locator(".card-pickup").innerText(), /35 мин/);
      const beforeRefresh = requests;
      await page.clock.fastForward(61000);
      await page.waitForFunction(
        () =>
          document.querySelector(".catalogue-grid h3")?.textContent ===
          "Обновлённая цена сервера",
      );
      for (
        let attempt = 0;
        requests <= beforeRefresh && attempt < 40;
        attempt++
      )
        await page.waitForTimeout(25);
      await page.waitForFunction(() =>
        document.querySelector(".card-pickup")?.textContent.includes("34 мин"),
      );
      assert.equal((await card.boundingBox()).height, before.height);
      assert.ok(
        requests > beforeRefresh,
        "visible catalogue refreshes after one minute",
      );
      await page.unroute("**/api/v2/offers?**");
      await page.route("**/api/v2/offers?**", (route) =>
        route.fulfill({ json: { items: "invalid" } }),
      );
      await page
        .getByRole("checkbox", {
          name: "Закончатся в течение 2 часов",
          exact: true,
        })
        .check();
      await page
        .getByRole("button", { name: "Применить", exact: true })
        .click();
      await page
        .getByRole("alert")
        .filter({ hasText: "Не удалось загрузить предложения" })
        .waitFor();
      assert.equal(
        await page.locator(".catalogue-grid .offer-card").count(),
        0,
      );
      await page.unroute("**/api/v2/offers?**");
      await page.clock.resume();
      // Admin credential exists only in this node test process, never in browser code.
      async function create(title, quantityLeft, endsAt) {
        const response = await fetch(`${backend}/api/admin/offers`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Admin-Key": process.env.DAMTAP_TEST_ADMIN_KEY,
          },
          body: JSON.stringify({
            title,
            venue: "Тестовое заведение",
            category: "ready",
            district: "Тестовый район",
            address: "Тестовый адрес",
            image: "/images/food/chicken-quinoa-bowl.webp",
            distanceKm: 0,
            price: 620,
            oldPrice: 1240,
            quantityLeft,
            endsAt,
            pickupStartsAt: new Date(Date.now() - 60000).toISOString(),
            pickupInstructions: "Тестовая выдача",
            allergens: [],
          }),
        });
        assert.equal(response.status, 201);
        return response.json();
      }
      const sold = await create(
        "Все порции разобрали",
        0,
        new Date(Date.now() + 3600000).toISOString(),
      );
      await page.goto(`${origin}/offers/${sold.id}`);
      await page
        .getByRole("heading", { name: sold.title, exact: true })
        .waitFor();
      assert.match(
        await page.locator(".detail-availability").innerText(),
        /Все порции разобрали/,
      );
      const expiring = await create(
        "Заканчивается сейчас",
        2,
        new Date(Date.now() + 1000).toISOString(),
      );
      await new Promise((resolve) => setTimeout(resolve, 1100));
      await page.goto(`${origin}/offers/${expiring.id}`);
      await page
        .getByRole("heading", { name: expiring.title, exact: true })
        .waitFor();
      assert.match(
        await page.locator(".detail-order-status").innerText(),
        /Срок предложения истёк/,
      );
      for (let index = 0; index < 2; index++)
        await create(
          `Проверка пагинации ${index}`,
          2,
          new Date(Date.now() + 3600000).toISOString(),
        );
      const paginationPage = await browser.newPage({ reducedMotion: "reduce" });
      await paginationPage.goto(`${origin}/offers?sort=price`);
      await paginationPage.locator(".catalogue-grid").waitFor();
      assert.equal(
        await paginationPage.locator(".catalogue-grid .offer-card").count(),
        12,
      );
      const pages = paginationPage.getByRole("navigation", {
        name: "Страницы каталога",
        exact: true,
      });
      assert.ok(
        await pages.getByRole("button", { name: "Назад" }).isDisabled(),
      );
      assert.equal(await pages.locator("[aria-current=page]").innerText(), "1");
      assert.match(await pages.innerText(), /Показано 1–12 из 22 предложений/);
      await pages.getByRole("button", { name: "Далее", exact: true }).click();
      await paginationPage.waitForURL(
        (url) => url.searchParams.get("page") === "1",
      );
      await paginationPage.waitForFunction(
        () =>
          document.querySelectorAll(".catalogue-grid .offer-card").length ===
          10,
      );
      assert.equal(
        new URL(paginationPage.url()).searchParams.get("sort"),
        "price",
      );
      assert.ok(
        await pages.getByRole("button", { name: "Далее" }).isDisabled(),
      );
      assert.equal(await pages.locator("[aria-current=page]").innerText(), "2");
      assert.match(await pages.innerText(), /Показано 13–22 из 22 предложений/);
      await paginationPage.goBack();
      await paginationPage.waitForFunction(
        () =>
          document.querySelectorAll(".catalogue-grid .offer-card").length ===
          12,
      );
      await pages.getByRole("button", { name: "Страница 2" }).click();
      await paginationPage.waitForURL(
        (url) => url.searchParams.get("page") === "1",
      );
      await paginationPage
        .locator(".catalogue-grid .offer-card")
        .first()
        .waitFor();
      await paginationPage
        .getByRole("button", { name: /^Выпечка/ })
        .first()
        .click();
      await paginationPage.waitForURL(
        (url) =>
          url.searchParams.get("category") === "bakery" &&
          !url.searchParams.has("page"),
      );
      await paginationPage
        .locator(".catalogue-grid .offer-card")
        .first()
        .waitFor();
      assert.equal(await pages.count(), 0);
      assert.equal(
        new URL(paginationPage.url()).searchParams.get("sort"),
        "price",
      );
      await paginationPage.goto(`${origin}/offers?page=99&sort=price`);
      await paginationPage.waitForURL(
        (url) => url.searchParams.get("page") === "1",
      );
      await pages.getByRole("button", { name: "Назад" }).click();
      await paginationPage.waitForURL((url) => !url.searchParams.has("page"));
    } finally {
      await browser.close();
    }
  },
);
