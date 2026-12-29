import { chooseOption } from "./select-option.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

// Uses the existing node:test runner. Start DamTap before running test:responsive.
const origin = process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3000";
const output = new URL("../output/playwright/", import.meta.url);
const viewports = [
  [320, 568],
  [360, 800],
  [375, 812],
  [390, 844],
  [430, 932],
  [768, 1024],
  [820, 1024],
  [1023, 768],
  [1199, 900],
  [1024, 768],
  [1280, 900],
  [1440, 900],
  [1920, 1080],
];

async function ready(page) {
  await page.waitForFunction(
    () =>
      document.querySelectorAll("main#main").length === 1 &&
      document.querySelector("main#main").getAttribute("aria-busy") !== "true",
  );
  await page.locator("main#main").waitFor();
  if (new URL(page.url()).pathname === "/") {
    await page.locator(".hero article").first().waitFor();
    await page.locator(".offer-section .offer-card").first().waitFor();
  }
  await page.evaluate(() => document.fonts.ready);
  if (await page.locator('[role="timer"]').count()) {
    await page.waitForFunction(
      () =>
        !document.querySelector('[role="timer"]').textContent.includes("--"),
    );
  }
}

async function overflow(page) {
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
    `Page overflow: ${page.url()}`,
  );
}

async function screenshot(page, name) {
  if (await page.locator("#business").count()) {
    await page.locator("#business").scrollIntoViewIfNeeded();
    await page.locator("#business img").first().waitFor();
    await page.locator("#how-it-works").scrollIntoViewIfNeeded();
    await page.locator("#how-it-works img:visible").first().waitFor();
  }
  // Scroll through lazy illustrations before the full-page capture.
  for (const image of await page.locator("main img").all()) {
    const inViewHorizontally = await image.evaluate((img) => {
      const rect = img.getBoundingClientRect();
      return rect.right > 0 && rect.left < window.innerWidth;
    });
    if (!inViewHorizontally) continue;
    await image.evaluate((img) =>
      window.scrollTo(0, img.getBoundingClientRect().top + window.scrollY),
    );
    await image.evaluate((img) => img.decode());
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: new URL(name, output).pathname,
    fullPage: true,
  });
  await page.screenshot({
    path: new URL(name.replace(".png", "-viewport.png"), output).pathname,
  });
}

async function currentNav(page, href) {
  const selected = page.locator(".mobile-nav [aria-current]");
  await selected.waitFor({ state: "attached" });
  assert.equal(await selected.count(), 1);
  if (href) assert.equal(await selected.getAttribute("href"), href);
  else assert.equal(await selected.getAttribute("aria-pressed"), "true");
}

const metrics = [];
test(
  "responsive marketplace in the rendered browser",
  { timeout: 240_000 },
  async (t) => {
    await mkdir(output, { recursive: true });
    const browser = await chromium.launch({
      channel: process.env.DAMTAP_BROWSER_CHANNEL,
      headless: true,
    });
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      for (const [width, height] of viewports) {
        await t.test(
          `${width} × ${height}: home, catalogue, details, footer`,
          async () => {
            await page.setViewportSize({ width, height });
            await page.goto(origin);
            await ready(page);
            await overflow(page);
            assert.equal(
              await page.locator(".mobile-nav").isVisible(),
              width < 768,
            );
            await currentNav(page, "/");
            const cards = page.locator(".offer-section .offer-card");
            assert.equal(await cards.count(), 3);
            assert.equal(
              await page.locator(".offer-section .offer-card:visible").count(),
              width >= 768 && width < 1024 ? 2 : 3,
            );
            const favoriteTarget = await cards
              .first()
              .locator(".offer-favorite")
              .boundingBox();
            assert.ok(
              favoriteTarget.width >= 44 && favoriteTarget.height >= 44,
            );
            assert.ok(
              await cards.evaluateAll((elements) =>
                elements.every((card) =>
                  [
                    ...card.querySelectorAll(
                      "h3, .prices, .venue, .card-pickup, .offer-open",
                    ),
                  ].every(
                    (el) =>
                      el.scrollWidth <= el.clientWidth + 1 &&
                      el.scrollHeight <= el.clientHeight + 1,
                  ),
                ),
              ),
            );
            const columns = await page
              .locator(".featured-grid")
              .evaluate(
                (el) =>
                  getComputedStyle(el).gridTemplateColumns.split(" ").length,
              );
            if (width < 768) assert.equal(columns, 1);
            const first = await cards.first().boundingBox();
            const second = await cards.nth(1).boundingBox();
            if (width < 768) {
              assert.ok(Math.abs(first.x - second.x) < 1);
              assert.ok(second.y >= first.y + first.height);
              const photo = await cards
                .first()
                .locator(".offer-image")
                .boundingBox();
              assert.ok(
                photo.width >= width - 33,
                "Mobile food photos fill the available card width",
              );
              assert.ok(
                photo.height >= (width - 32) / 1.61,
                "Food photos remain large enough to inspect",
              );
            }
            metrics.push({
              width,
              height,
              hero: await page
                .locator(".hero")
                .evaluate((el) => el.getBoundingClientRect().height),
              firstOfferY: Math.round(first.y),
            });
            await screenshot(page, `after-home-${width}.png`);
            for (const id of ["#how-it-works", "#business", "#about"]) {
              await page.locator(id).scrollIntoViewIfNeeded();
              await currentNav(page, "/");
            }
            const lastFooterLink = page.locator(".site-footer a").last();
            await lastFooterLink.focus();
            if (width < 768) {
              const bottom = await lastFooterLink.boundingBox();
              const nav = await page.locator(".mobile-nav").boundingBox();
              assert.ok(
                bottom.y >= 64 && bottom.y + bottom.height <= nav.y + 1,
                "Focused footer link is above fixed navigation",
              );
            }
            assert.equal(
              await page.locator(".hero h1").textContent(),
              "Хорошая еда не должна пропадать",
            );
            assert.equal(
              await page.getByRole("searchbox").getAttribute("placeholder"),
              "Найти блюдо или заведение...",
            );
            assert.deepEqual(
              await page.locator(".categories strong").allTextContents(),
              ["Выпечка", "Готовая еда", "Десерты", "Напитки"],
            );
            const lastCategory = page.getByRole("button", {
              name: "Напитки 2 предложения",
              exact: true,
            });
            await lastCategory.scrollIntoViewIfNeeded();
            await lastCategory.focus();
            await overflow(page);
            await page.goto(`${origin}/offers`);
            await ready(page);
            await overflow(page);
            await currentNav(page, "/offers");
            const shell = await page.locator(".catalogue-page").boundingBox();
            const header = await page.locator(".header-inner").boundingBox();
            assert.equal(Math.round(shell.x), Math.round(header.x));
            assert.equal(Math.round(shell.width), Math.round(header.width));
            assert.ok(shell.width <= 1280);
            if (width >= 1280)
              assert.equal(
                await page
                  .locator(".catalogue-grid")
                  .evaluate(
                    (el) =>
                      getComputedStyle(el).gridTemplateColumns.split(" ")
                        .length,
                  ),
                3,
              );
            assert.equal(
              await page.locator(".catalogue-sidebar").isVisible(),
              width >= 1024,
            );
            await screenshot(page, `after-offers-${width}.png`);
            const detail = page.locator(".catalogue-grid h3 a").first();
            await detail.click();
            await page.locator(".detail-summary").waitFor();
            await overflow(page);
            await currentNav(page, "/offers");
            await page
              .getByRole(
                process.env.NEXT_PUBLIC_AUTH_ENABLED === "true"
                  ? "link"
                  : "button",
                {
                  name:
                    process.env.NEXT_PUBLIC_AUTH_ENABLED === "true"
                      ? "Войти для бронирования"
                      : "Бронирование недоступно",
                },
              )
              .waitFor();
            await screenshot(page, `after-detail-${width}.png`);
          },
        );
      }
      await t.test(
        "hero navigation, favorite sync, offer details and nearby entry",
        async () => {
          await page.setViewportSize({ width: 1280, height: 900 });
          await page.goto(origin);
          await ready(page);
          const hero = page.locator(".hero");
          const dots = hero.getByRole("button", { name: /^Показать блюдо/ });
          assert.equal(await dots.count(), 5);
          assert.ok(await page.locator(".hero + .food-search").isVisible());
          const active = hero.getByRole("article");
          const first = await active.getByRole("heading").textContent();
          await hero.getByRole("button", { name: "Следующее блюдо" }).click();
          await hero
            .locator('[aria-current="true"][aria-label^="Показать блюдо 2"]')
            .waitFor();
          assert.notEqual(
            await active.getByRole("heading").textContent(),
            first,
          );
          await page.keyboard.press("ArrowLeft");
          await hero
            .locator('[aria-current="true"][aria-label^="Показать блюдо 1"]')
            .waitFor();
          await dots.last().click();
          await hero
            .locator('[aria-current="true"][aria-label^="Показать блюдо 5"]')
            .waitFor();
          await hero.getByRole("button", { name: "Следующее блюдо" }).click();
          await hero
            .locator('[aria-current="true"][aria-label^="Показать блюдо 1"]')
            .waitFor();
          const favorite = active.getByRole("button");
          await favorite.click();
          assert.equal(
            await page
              .locator(".offer-section .offer-favorite")
              .first()
              .getAttribute("aria-pressed"),
            "true",
          );
          await favorite.click();
          await active.getByRole("link", { name: "Подробнее о блюде" }).click();
          await page.locator(".detail-summary").waitFor();
          assert.equal(
            await page.locator(".detail-summary h1").textContent(),
            first,
          );
          await page.goto(origin);
          await ready(page);
          await hero.getByRole("link", { name: "Блюда рядом со мной" }).click();
          await page
            .getByRole("heading", { name: "Найдём предложения рядом" })
            .waitFor();
          assert.equal(new URL(page.url()).searchParams.get("nearby"), "true");
        },
      );
      await t.test(
        "mobile search, category, filters, sorting, favorites, details and keyboard",
        async () => {
          await page.setViewportSize({ width: 430, height: 932 });
          await page.goto(origin);
          await ready(page);
          await page.getByRole("searchbox").fill("круассан");
          await page
            .getByRole("button", { name: "Найти еду", exact: true })
            .click();
          await page.waitForURL(
            (url) =>
              url.pathname === "/offers" &&
              url.searchParams.get("q") === "круассан",
          );
          await page.waitForFunction(
            () =>
              document.querySelectorAll(".catalogue-grid .offer-card")
                .length === 1,
          );
          await overflow(page);
          await page.goto(origin);
          await ready(page);
          const favorite = page
            .locator(".offer-section .offer-favorite")
            .first();
          await favorite.click();
          assert.equal(await favorite.getAttribute("aria-pressed"), "true");
          await page.locator(".mobile-nav button").click();
          await page.waitForURL(
            (url) => url.searchParams.get("favorites") === "true",
          );
          await page.waitForFunction(
            () =>
              document
                .querySelector(".mobile-nav button")
                ?.getAttribute("aria-pressed") === "true",
          );
          await currentNav(page, null);
          await page.waitForFunction(
            () =>
              document.querySelectorAll(".catalogue-grid .offer-card")
                .length === 1,
          );
          await page.locator(".catalogue-grid h3 a").click();
          await page
            .getByRole("button", { name: "Убрать из избранного", exact: true })
            .click();
          assert.equal(
            await page
              .getByRole("button", {
                name: "Сохранить в избранное",
                exact: true,
              })
              .getAttribute("aria-pressed"),
            "false",
          );
          await page.goto(origin);
          await ready(page);
          await page
            .getByRole("button", { name: "Выпечка 4 предложения", exact: true })
            .click();
          await page.waitForURL(
            (url) => url.searchParams.get("category") === "bakery",
          );
          await page.waitForFunction(
            () =>
              document.querySelectorAll(".catalogue-grid .offer-card")
                .length === 4,
          );
          await overflow(page);
          await page.goto(`${origin}/offers`);
          await ready(page);
          await page
            .getByRole("button", { name: "Фильтры", exact: true })
            .click();
          const drawer = page.getByRole("dialog", {
            name: "Фильтры",
            exact: true,
          });
          await chooseOption(
            page,
            drawer.getByRole("combobox", { name: "Район", exact: true }),
            "Есильский район",
          );
          await page
            .getByRole("button", { name: "Применить фильтры", exact: true })
            .click();
          await drawer.waitFor({ state: "hidden" });
          await page.waitForURL(
            (url) => url.searchParams.get("district") === "Есильский район",
          );
          await page.waitForFunction(() => {
            const locations = [
              ...document.querySelectorAll(".catalogue-grid .card-location"),
            ];
            return (
              locations.length > 0 &&
              locations.every((el) => el.textContent === "Есильский район")
            );
          });
          assert.ok(
            (await page.locator(".catalogue-grid .offer-card").count()) > 0,
          );
          await overflow(page);
          await page
            .getByRole("button", {
              name: "Убрать фильтр: Есильский район",
              exact: true,
            })
            .click();
          await page.waitForFunction(
            () => !new URLSearchParams(location.search).has("district"),
          );
          await page
            .getByRole("button", { name: "Показать карту", exact: true })
            .click();
          await page
            .getByRole("heading", { name: "Карта пока недоступна" })
            .waitFor();
          await overflow(page);
          await page
            .getByRole("button", { name: "Показать карточки", exact: true })
            .click();
          await page.locator(".catalogue-grid").waitFor();
          await page
            .getByRole("combobox", { name: /^Сортировка/ })
            .filter({ visible: true })
            .click();
          await page.getByRole("option", { name: /Сначала дешевле/ }).click();
          await page.waitForURL(
            (url) => url.searchParams.get("sort") === "price",
          );
          await ready(page);
          const prices = await page
            .locator(".catalogue-grid .prices strong")
            .allTextContents();
          assert.equal(prices.length, 12);
          const numbers = prices.map((price) =>
            Number(price.replace(/[^0-9]/g, "")),
          );
          assert.deepEqual(
            numbers,
            [...numbers].sort((a, b) => a - b),
          );
          const windows = await page.locator(".card-pickup").allTextContents();
          assert.ok(
            windows.every(
              (value) =>
                /\d{2}:\d{2}/.test(value) && !/\d+:\d+:\d+/.test(value),
            ),
          );
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.keyboard.press("Tab");
          assert.ok(
            await page.evaluate(() =>
              document.activeElement.matches(":focus-visible"),
            ),
          );
          const focusStyle = await page.evaluate(
            () => getComputedStyle(document.activeElement).outlineStyle,
          );
          assert.notEqual(focusStyle, "none");
          await overflow(page);
        },
      );
      await t.test(
        "sidebar applies price drafts, compact districts, history and accessible mobile sheet",
        async () => {
          await page.setViewportSize({ width: 1440, height: 1000 });
          await page.goto(`${origin}/offers`);
          await ready(page);
          assert.equal(await page.locator(".catalogue-sidebar").count(), 1);
          assert.equal(
            (await page.locator(".catalogue-sidebar").boundingBox()).width,
            256,
          );
          assert.equal(
            (await page.locator(".catalogue-page").boundingBox()).width,
            1280,
          );
          assert.equal(
            await page
              .locator(".catalogue-layout")
              .evaluate((el) => getComputedStyle(el).columnGap),
            "24px",
          );
          assert.equal(
            await page
              .locator(".catalogue-grid")
              .evaluate(
                (el) =>
                  getComputedStyle(el).gridTemplateColumns.split(" ").length,
              ),
            3,
          );
          assert.equal(
            await page
              .getByRole("button", { name: "Сбросить", exact: true })
              .count(),
            0,
          );
          const panel = page.getByRole("complementary", {
            name: "Фильтры",
            exact: true,
          });
          const lower = panel.getByRole("spinbutton", {
            name: "От, ₸",
            exact: true,
          });
          const upper = panel.getByRole("spinbutton", {
            name: "До, ₸",
            exact: true,
          });
          const scale = await panel
            .getByRole("slider", { name: "Максимальная цена" })
            .getAttribute("aria-valuemax");
          await lower.fill("700");
          await upper.fill("700");
          assert.equal(
            await panel
              .getByRole("slider", { name: "Минимальная цена" })
              .getAttribute("aria-valuenow"),
            "700",
          );
          const upperThumb = panel.getByRole("slider", {
            name: "Максимальная цена",
          });
          await upperThumb.focus();
          await page.keyboard.press("ArrowRight");
          assert.equal(await upper.inputValue(), "701");
          assert.equal(
            await upperThumb.getAttribute("aria-valuemax"),
            scale,
            "typing inside the inventory range keeps the scale fixed",
          );
          await upper.fill("650");
          await panel
            .getByText("Цена «От» не должна превышать цену «До».")
            .waitFor();
          assert.equal(
            new URL(page.url()).searchParams.has("min"),
            false,
            "draft never applies implicitly",
          );
          await upper.fill("1500");
          const range = await panel
            .locator(".price-slider-range")
            .boundingBox();
          const thumbs = await panel.getByRole("slider").all();
          for (const [index, thumb] of thumbs.entries()) {
            const bounds = await thumb.boundingBox();
            assert.ok(
              Math.abs(
                bounds.y + bounds.height / 2 - range.y - range.height / 2,
              ) < 1,
            );
            assert.ok(
              Math.abs(
                bounds.x + bounds.width / 2 - range.x - index * range.width,
              ) < 1,
            );
          }
          assert.equal(range.height, 4);
          await panel.getByRole("slider", { name: "Минимальная цена" }).focus();
          await page.keyboard.press("ArrowLeft");
          assert.equal(await lower.inputValue(), "699");
          assert.equal(
            await upper.inputValue(),
            "1500",
            "moving the lower thumb preserves an explicit maximum",
          );
          await lower.fill("700");
          await page.screenshot({
            path: new URL("catalogue-price-desktop.png", output).pathname,
          });
          let release;
          const responseGate = new Promise((resolve) => {
            release = resolve;
          });
          await page.route(
            "**/api/v2/offers?**",
            async (route) => {
              await responseGate;
              await route.continue();
            },
            { times: 1 },
          );
          await panel
            .getByRole("button", { name: "Применить", exact: true })
            .click();
          await page.locator(".catalogue-skeleton").waitFor();
          assert.equal(
            await page.locator("main").getAttribute("aria-busy"),
            "true",
          );
          await page.screenshot({
            path: new URL("catalogue-loading.png", output).pathname,
          });
          release();
          await page.waitForURL(
            (url) => url.searchParams.get("max") === "1500",
          );
          await ready(page);
          const prices = await page
            .locator(".catalogue-grid .prices strong")
            .allTextContents();
          assert.ok(prices.length > 0);
          assert.ok(
            prices.every((price) => {
              const value = Number(price.replace(/[^0-9]/g, ""));
              return value >= 700 && value <= 1500;
            }),
          );
          const district = panel.getByRole("combobox", {
            name: "Район",
            exact: true,
          });
          const arrow = await district
            .locator(".select-chevron svg")
            .boundingBox();
          const field = await district.boundingBox();
          assert.equal(field.height, 44);
          assert.ok(
            Math.abs(arrow.y + arrow.height / 2 - field.y - field.height / 2) <
              1,
          );
          assert.ok(field.x + field.width - arrow.x - arrow.width >= 12);
          await district.click();
          assert.equal(
            await page
              .locator('.catalogue-sidebar button[aria-label="Район"]')
              .evaluate((el) => getComputedStyle(el).outlineStyle),
            "none",
          );
          await page.keyboard.press("Escape");
          await page.getByRole("listbox").waitFor({ state: "hidden" });
          await page.waitForFunction(
            () =>
              document.activeElement?.getAttribute("aria-label") === "Район",
          );
          await page.keyboard.press("Tab");
          await page.keyboard.press("Shift+Tab");
          assert.equal(
            await district.evaluate((el) => getComputedStyle(el).outlineWidth),
            "2px",
          );
          await chooseOption(page, district, "Есильский район");
          await panel
            .getByRole("checkbox", { name: "Можно забрать сейчас" })
            .check();
          assert.equal(new URL(page.url()).searchParams.has("district"), false);
          await panel
            .getByRole("button", { name: "Применить", exact: true })
            .click();
          await page.waitForURL(
            (url) => url.searchParams.get("district") === "Есильский район",
          );
          await ready(page);
          assert.equal(
            await panel
              .getByRole("combobox", { name: "Район", exact: true })
              .innerText(),
            "Есильский район",
          );
          await page.goBack();
          await page.waitForURL((url) => !url.searchParams.has("district"));
          await ready(page);
          await page.goForward();
          await page.waitForURL((url) => url.searchParams.has("district"));
          await ready(page);
          await page
            .getByRole("button", { name: "Сбросить", exact: true })
            .click();
          await page.waitForURL((url) => !url.searchParams.has("max"));
          await ready(page);
          let requests = 0;
          const countRequest = (request) => {
            if (request.url().includes("/api/v2/offers?")) requests++;
          };
          page.on("request", countRequest);
          const slider = panel.getByRole("slider", {
            name: "Максимальная цена",
          });
          const track = await panel
            .locator(".price-slider-track")
            .boundingBox();
          const leftThumb = await panel
            .getByRole("slider", { name: "Минимальная цена" })
            .boundingBox();
          const box = await slider.boundingBox();
          assert.ok(
            Math.abs(leftThumb.x + leftThumb.width / 2 - track.x) < 1,
            "track starts at the lower thumb center",
          );
          assert.ok(
            Math.abs(box.x + box.width / 2 - track.x - track.width) < 1,
            "track ends at the upper thumb center",
          );
          const root = await panel.locator(".price-slider").boundingBox();
          assert.ok(
            leftThumb.x >= root.x &&
              box.x + box.width <= root.x + root.width + 1,
            "touch targets stay inside the slider",
          );
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.mouse.down();
          await page.mouse.move(box.x - 65, box.y + box.height / 2, {
            steps: 12,
          });
          await page.mouse.up();
          assert.equal(requests, 0, "no API requests until explicit apply");
          await panel
            .getByRole("button", { name: "Применить", exact: true })
            .click();
          await page.waitForURL((url) => url.searchParams.has("max"));
          await ready(page);
          assert.equal(requests, 1);
          page.off("request", countRequest);
          await page
            .getByRole("button", { name: /^Убрать фильтр: До/ })
            .click();
          await ready(page);
          for (const width of [320, 768, 1024]) {
            await page.setViewportSize({ width, height: 800 });
            if (width >= 1024) {
              assert.ok(await panel.isVisible());
              continue;
            }
            const trigger = page.getByRole("button", { name: /^Фильтры/ });
            await trigger.click();
            const drawer = page.getByRole("dialog", {
              name: "Фильтры",
              exact: true,
            });
            await drawer.waitFor();
            await page.waitForFunction(
              () => !!document.activeElement.closest('[role="dialog"]'),
            );
            for (let step = 0; step < 22; step++) {
              await page.keyboard.press("Tab");
              assert.ok(
                await page.evaluate(
                  () => !!document.activeElement.closest('[role="dialog"]'),
                ),
              );
            }
            await overflow(page);
            const backgroundY = await page.evaluate(() => window.scrollY);
            await page.mouse.move(2, 2);
            await page.mouse.wheel(0, 500);
            await page.evaluate(
              () =>
                new Promise((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(resolve)),
                ),
            );
            assert.equal(
              await page.evaluate(() => window.scrollY),
              backgroundY,
            );
            await page.keyboard.press("Escape");
            await drawer.waitFor({ state: "hidden" });
            await page.waitForFunction(() =>
              document.activeElement?.classList.contains(
                "mobile-filter-trigger",
              ),
            );
            await trigger.click();
            await chooseOption(
              page,
              drawer.getByRole("combobox", { name: "Район", exact: true }),
              "Есильский район",
            );
            assert.equal(
              new URL(page.url()).searchParams.has("district"),
              false,
            );
            await page.screenshot({
              path: new URL(`after-filters-${width}-viewport.png`, output)
                .pathname,
            });
            await drawer
              .getByRole("button", { name: "Применить фильтры", exact: true })
              .click();
            await drawer.waitFor({ state: "hidden" });
            await page.waitForURL((url) => url.searchParams.has("district"));
            await ready(page);
            await page
              .getByRole("button", {
                name: "Убрать фильтр: Есильский район",
                exact: true,
              })
              .click();
            await ready(page);
          }
          await page.setViewportSize({ width: 1440, height: 900 });
          await page.goto(`${origin}/offers?min=999999`);
          await ready(page);
          await page.locator(".catalogue-empty").waitFor();
          await page
            .getByRole("button", {
              name: "Посмотреть все предложения",
              exact: true,
            })
            .click();
          await page.locator(".catalogue-grid .offer-card").first().waitFor();
        },
      );
      await t.test(
        "featured grid keyboard navigation and resize preserve the mobile grid",
        async () => {
          await page.setViewportSize({ width: 1024, height: 768 });
          await page.goto(origin);
          await ready(page);
          const grid = page.locator(".featured-grid");
          assert.equal(
            await grid.evaluate(
              (el) =>
                getComputedStyle(el).gridTemplateColumns.split(" ").length,
            ),
            3,
          );
          await grid.locator("h3 a").last().focus();
          await page.keyboard.press("Tab");
          assert.ok(
            await grid
              .locator(".offer-open")
              .last()
              .evaluate((el) => el.matches(":focus-visible")),
          );
          await page.setViewportSize({ width: 430, height: 932 });
          await page.waitForFunction(
            () =>
              getComputedStyle(document.querySelector(".featured-grid"))
                .transform === "none",
          );
          assert.equal(
            await page
              .locator(".featured-grid")
              .evaluate((el) => getComputedStyle(el).display),
            "grid",
          );
          const first = await page.locator(".offer-card").first().boundingBox();
          assert.equal(Math.round(first.x), 16);
          await overflow(page);
          await currentNav(page, "/");
        },
      );
      await t.test(
        "new examples are discoverable and generated-photo badges are absent",
        async () => {
          await page.goto(`${origin}/offers`);
          await ready(page);
          assert.equal(
            await page.locator(".catalogue-grid .offer-card").count(),
            12,
          );
          assert.equal(
            await page.getByText("ИИ-фото", { exact: true }).count(),
            0,
          );
          assert.equal(
            await page.locator(".catalogue-grid .image-caption").count(),
            0,
          );
          await page.goto(`${origin}/offers/15`);
          await page
            .getByRole("heading", {
              name: "Молочный набор для завтрака",
              exact: true,
            })
            .waitFor();
          await overflow(page);
        },
      );
      await t.test(
        "route content animates without moving navigation and honors reduced motion",
        async () => {
          await page.goto(origin);
          await ready(page);
          assert.equal(
            await page
              .locator("main#main")
              .evaluate((el) => getComputedStyle(el).animationName),
            "none",
          );
          const animated = await browser.newContext({
            reducedMotion: "no-preference",
            viewport: { width: 430, height: 932 },
          });
          const animatedPage = await animated.newPage();
          try {
            await animatedPage.goto(`${origin}/offers`);
            await ready(animatedPage);
            assert.equal(
              await animatedPage
                .locator("main#main")
                .evaluate((el) => getComputedStyle(el).animationName),
              "route-content-enter",
            );
            assert.equal(
              await animatedPage
                .locator(".mobile-nav")
                .evaluate((el) => getComputedStyle(el).animationName),
              "none",
            );
            const link = animatedPage.locator(".catalogue-grid h3 a").first();
            await link.click();
            await animatedPage.locator(".detail-summary").waitFor();
            assert.equal(
              await animatedPage
                .locator("main#main")
                .evaluate((el) => getComputedStyle(el).animationName),
              "route-content-enter",
            );
            await animatedPage
              .getByRole("link", { name: "К предложениям", exact: true })
              .click();
            await animatedPage.locator(".catalogue-grid").waitFor();
            await overflow(animatedPage);
          } finally {
            await animated.close();
          }
        },
      );
      await t.test(
        "category rail controls and active category stay reachable",
        async () => {
          await page.setViewportSize({ width: 1440, height: 900 });
          await page.goto(origin);
          await ready(page);
          const rail = page.getByRole("navigation", {
            name: "Категории продуктов",
            exact: true,
          });
          assert.ok(
            await rail.evaluate((el) => el.scrollWidth <= el.clientWidth),
          );
          assert.equal(await rail.locator("button:disabled").count(), 0);
          await page.setViewportSize({ width: 900, height: 900 });
          await page
            .getByRole("button", { name: "Следующие категории", exact: true })
            .click();
          assert.ok(await rail.evaluate((el) => el.scrollLeft > 0));
          await page
            .getByRole("button", { name: "Предыдущие категории", exact: true })
            .click();
          assert.equal(await rail.evaluate((el) => el.scrollLeft), 0);
          await rail
            .getByRole("button", { name: "Десерты 2 предложения" })
            .click();
          await page.waitForURL(
            (url) => url.searchParams.get("category") === "desserts",
          );
          await page.locator(".catalogue-grid .offer-card").first().waitFor();
          assert.equal(
            await page.locator(".catalogue-grid .offer-card").count(),
            2,
          );
          await page.setViewportSize({ width: 430, height: 932 });
          await page.goto(`${origin}/offers?category=drinks`);
          await ready(page);
          const categories = page.getByRole("navigation", {
            name: "Категории предложений",
            exact: true,
          });
          const selected = categories.locator('[aria-pressed="true"]');
          const selectedBounds = await selected.boundingBox();
          const railBounds = await categories.boundingBox();
          assert.ok(
            selectedBounds.x >= railBounds.x - 1 &&
              selectedBounds.x + selectedBounds.width <=
                railBounds.x + railBounds.width + 1,
          );
          await overflow(page);
        },
      );
      await t.test(
        "card actions preserve filters and show actual low stock",
        async () => {
          await page.goto(`${origin}/offers?category=bakery&max=1000`);
          await ready(page);
          const card = page.locator(".catalogue-grid .offer-card").first();
          await card.locator(".offer-open").click();
          await page.locator(".detail-summary").waitFor();
          assert.ok(
            new URL(page.url()).searchParams
              .get("returnTo")
              .includes("category=bakery"),
          );
          await page
            .getByRole("link", { name: "К предложениям", exact: true })
            .click();
          await page.locator(".catalogue-grid").waitFor();
          assert.equal(new URL(page.url()).searchParams.get("max"), "1000");
          await page.goto(origin);
          await ready(page);
          await page.goto(`${origin}/offers`);
          await ready(page);
          await page
            .getByRole("navigation", { name: "Страницы каталога" })
            .getByRole("button", { name: "Далее" })
            .click();
          await page.waitForURL((url) => url.searchParams.get("page") === "1");
          await ready(page);
          assert.equal(
            await page.locator(".catalogue-grid .offer-card").count(),
            8,
          );
          assert.equal(
            await page.locator("#offer-4 .card-stock").innerText(),
            "Осталось 2 порции",
          );
          await page.goto(origin);
          await ready(page);
          await page
            .getByRole("link", { name: "Открыть каталог", exact: true })
            .click();
          await page.locator(".catalogue-grid").waitFor();
          assert.equal(
            await page.locator(".catalogue-grid .offer-card").count(),
            12,
          );
          await overflow(page);
        },
      );
      await t.test(
        "long Russian and Kazakh content reflows without clipping",
        async () => {
          await page.goto(origin);
          await ready(page);
          await page
            .locator(".offer-card h3 a")
            .first()
            .evaluate((el) => {
              el.textContent =
                "Большой вечерний набор свежей выпечки — Құнарлы тағам және көкөністер";
            });
          for (const width of [320, 360, 430]) {
            await page.setViewportSize({ width, height: 800 });
            await overflow(page);
            assert.ok(
              await page
                .locator(".offer-card h3")
                .first()
                .evaluate(
                  (el) =>
                    el.scrollHeight <= el.clientHeight + 1 &&
                    el.scrollWidth <= el.clientWidth + 1,
                ),
            );
          }
        },
      );
      await t.test(
        "empty favorites and missing routes remain usable on mobile",
        async () => {
          await page.setViewportSize({ width: 320, height: 568 });
          await page.goto(`${origin}/offers?favorites=true`);
          await ready(page);
          await currentNav(page, null);
          assert.equal(
            await page.locator(".catalogue-grid .offer-card").count(),
            0,
          );
          await overflow(page);
          assert.equal(await page.locator(".catalogue-toolbar").count(), 0);
          assert.equal(await page.locator(".catalogue-search").count(), 0);
          await screenshot(page, "after-empty-favorites-320.png");
          await page
            .getByRole("link", { name: "Поиск продуктов", exact: true })
            .click();
          await page.locator(".catalogue-grid").waitFor();
          assert.equal(
            new URL(page.url()).searchParams.has("favorites"),
            false,
          );
          for (const path of ["/missing-page", "/offers/missing-offer"]) {
            await page.goto(origin + path);
            await page.getByRole("heading", { level: 1 }).waitFor();
            await overflow(page);
            const main = page.locator("main");
            const missingPage = path === "/missing-page";
            const catalogue = main.getByRole("link", {
              name: missingPage ? "В каталог" : "Смотреть предложения",
              exact: true,
            });
            assert.ok(await catalogue.isVisible());
            assert.equal(await catalogue.getAttribute("href"), "/offers");
            if (missingPage) {
              assert.equal(
                await main.getByRole("heading", { level: 1 }).innerText(),
                "Страница не найдена",
              );
              assert.ok(
                await main.getByText("404", { exact: true }).isVisible(),
              );
              const home = main.getByRole("link", {
                name: "На главную",
                exact: true,
              });
              assert.ok(await home.isVisible());
              assert.equal(await home.getAttribute("href"), "/");
              await main
                .locator("img")
                .first()
                .evaluate((image) => image.decode());
            }
          }
        },
      );
      assert.deepEqual(errors, [], "No browser runtime errors");
    } finally {
      await writeFile(
        new URL("responsive-metrics.json", output),
        JSON.stringify(metrics, null, 2),
      );
      await context.close();
      await browser.close();
    }
  },
);
