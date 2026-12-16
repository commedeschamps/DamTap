import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3100";
test(
  "guest access, auth pages, contextual intent and session boundary",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      channel: process.env.DAMTAP_BROWSER_CHANNEL,
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(6000);
    let customer = null,
      status = 503,
      writes = 0,
      logins = 0;
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (r) => {
      if (
        r.method() === "POST" &&
        new URL(r.url()).pathname === "/api/reservations"
      )
        writes++;
    });
    await page.route("**/api/auth/*", (route) => {
      const action = route.request().url().split("/").pop();
      if (action === "session") return route.fulfill({ json: { customer } });
      if (action === "logout") {
        customer = null;
        return route.fulfill({ json: { ok: true } });
      }
      if (action === "login") logins++;
      if (status === 200) customer = { id: "test", firstName: "Айша" };
      return route.fulfill({ status, json: { ok: status === 200 } });
    });
    async function shot(name, fullPage = true) {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          Array.from(document.images)
            .filter(
              (i) =>
                i.offsetWidth &&
                i.closest("main#main:not(.detail-page),[role=dialog]"),
            )
            .map((i) => i.decode()),
        );
      });
      await page.screenshot({
        path: "output/playwright/auth/" + name + ".png",
        fullPage,
        animations: "disabled",
      });
    }
    const enabled = process.env.NEXT_PUBLIC_AUTH_ENABLED === "true";
    const submit = page.locator("form button[type=submit]").last();
    const fill = async () => {
      await page.locator("input[name=email]").fill("guest@example.com");
      await page.locator("input[name=password]").fill("test only");
    };
    const fits = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        page.url(),
      );
    await page.goto(origin);
    await page.locator(".hero").first().waitFor();
    await page.locator(".site-header").waitFor();
    await page.keyboard.press("Tab");
    assert.equal(
      await page.locator(":focus").textContent(),
      "Перейти к содержимому",
    );
    await page.getByRole("button", { name: "Меню аккаунта" }).click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: "Создать аккаунт" })
      .waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Войти", exact: true }).click();
    await page.waitForURL("**/auth/login");
    for (const width of [
      1920, 1440, 1280, 1024, 1023, 820, 768, 767, 430, 390, 375, 360, 320,
    ]) {
      await page.setViewportSize({ width, height: width < 400 ? 800 : 900 });
      for (const mode of ["login", "register"]) {
        if (mode === "login") await page.goto(origin + "/auth/login");
        else await page.getByRole("link", { name: "Создать аккаунт" }).click();
        await page.waitForURL("**/auth/" + mode);
        await page.locator("form").waitFor();
        await fits();
        if ([1440, 768, 390, 320].includes(width))
          await shot(mode + "-" + width);
        if (!enabled) {
          assert.ok(await submit.isDisabled());
          assert.equal(await page.locator("form input:enabled").count(), 0);
          await page
            .getByRole("link", { name: "Смотреть предложения без входа" })
            .waitFor();
          continue;
        }
        await submit.click();
        assert.equal(
          await page.locator("input[aria-invalid=true]").count(),
          mode === "login" ? 2 : 3,
        );
        assert.ok(
          await page
            .locator("input")
            .first()
            .evaluate((el) => el === document.activeElement),
        );
        if (width === 390 && mode === "register") await shot("validation");
      }
    }
    if (enabled) {
      await page.route(
        "**/api/auth/session",
        (route) => route.fulfill({ status: 503, json: {} }),
        { times: 2 },
      );
      await page.goto(origin + "/account");
      await page.getByRole("heading", { name: "Аккаунт недоступен" }).waitFor();
      await page.getByRole("button", { name: "Повторить" }).click();
      await page.waitForURL("**/auth/login");
    }
    await page.goto(origin + "/account/reservations");
    await page.waitForURL("**/auth/login?next=reservations");
    if (enabled) {
      await fill();
      await submit.click();
    } else assert.ok(await submit.isDisabled());
    await page.getByText(/Сервис аккаунтов недоступен/).waitFor();
    await shot("unavailable");

    assert.equal(logins, enabled ? 1 : 0);
    for (const mode of ["verify-email", "reset-password", "forgot-password"]) {
      await page.goto(origin + "/auth/" + mode);
      if (enabled) {
        await submit.click();
        await page.getByRole("alert").first().waitFor();
      } else assert.ok(await submit.isDisabled());
      await fits();
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(origin + "/offers?sort=price");
    await page.locator(".catalogue-grid h3 a").first().click();
    const triggerName = enabled ? "Войти для проверки" : "О бронировании";
    const trigger = page.getByRole("button", {
      name: triggerName,
    });
    await trigger.waitFor();
    const original = page.url();
    const dialog = page.getByRole("dialog");
    assert.equal(await dialog.count(), 0);
    await page.getByLabel("Количество порций").selectOption("2");
    await trigger.focus();
    await page.keyboard.press("Enter");
    await dialog.waitFor();
    await dialog.getByText("Ещё один шаг").waitFor();
    await dialog.getByText("2 порции").waitFor();
    await shot("dialog", false);
    await page.keyboard.press("Shift+Tab");
    assert.ok(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(
      (name) => document.activeElement?.textContent === name,
      triggerName,
      {
        timeout: 1500,
      },
    );
    assert.ok(await trigger.evaluate((el) => el === document.activeElement));
    assert.equal(page.url(), original);
    await page.setViewportSize({ width: 320, height: 568 });
    await trigger.click();
    await fits();
    await dialog.getByText("Создать аккаунт").click();
    await dialog.locator("[name=firstName]").waitFor();
    await dialog.getByRole("button", { name: "Войти", exact: true }).click();
    if (enabled) {
      await fill();
      status = 401;
      await submit.click();
      await dialog.getByText(/Неверная почта/).waitFor();
      await shot("credentials", false);
      status = 429;
      await submit.click();
      await dialog.getByText(/Слишком много/).waitFor();
      status = 200;
      await page.route("**/api/offers/*", async (route) => {
        const response = await route.fetch();
        const data = await response.json();
        await route.fulfill({ json: { ...data, price: data.price - 1 } });
      });
      await submit.click();
      await dialog.getByText(/Цена изменилась/).waitFor();
      assert.equal(page.url(), original);
      await dialog.getByText("К предложению").click();
      await page.getByRole("link", { name: "Профиль" }).click();
      await page.getByRole("heading", { name: "Айша" }).waitFor();
      const reservation = {
        id: "booking",
        offerId: "1",
        title: "Тестовая порция",
        venue: "Кафе",
        address: "Адрес",
        quantity: 2,
        unitPrice: 750,
        totalPrice: 1500,
        quantityLeft: 2,
        pickupStartsAt: "2030-01-01T00:00:00Z",
        endsAt: "2030-01-01T01:00:00Z",
        createdAt: "2029-12-31T23:00:00Z",
        status: "ACTIVE",
      };
      let cancels = 0;
      await page.route("**/api/reservations", (route) =>
        route.fulfill({ json: [reservation] }),
      );
      await page.route("**/api/reservations/booking/cancel", (route) => {
        cancels++;
        return route.fulfill({ json: { ...reservation, status: "CANCELLED" } });
      });
      await page.getByRole("link", { name: "Мои бронирования" }).click();
      await page.getByText("Активно", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Отменить бронирование" }).click();
      assert.equal(cancels, 0);
      await page.getByRole("button", { name: "Подтвердить отмену" }).click();
      await page.getByText("Отменено", { exact: true }).waitFor();
      assert.equal(cancels, 1);
      await page.getByRole("button", { name: "Выйти" }).click();
      await page.waitForURL("**/offers");
    }
    if (!enabled) {
      await page.keyboard.press("Escape");
      await page.getByRole("link", { name: "Профиль", exact: true }).click();
      await page.waitForURL("**/auth/login");
    }
    assert.equal(writes, 0);
    assert.deepEqual(errors, []);
  },
);
