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
      logins = 0,
      registrations = 0,
      expiresIn = 600,
      destination = "/account";
    let sessionOutage = false;
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (r) => {
      if (
        r.method() === "POST" &&
        new URL(r.url()).pathname === "/api/auth/reservations"
      )
        writes++;
    });
    await page.route("**/api/auth/*", (route) => {
      const action = route.request().url().split("/").pop();
      if (action === "session") {
        if (sessionOutage) return route.fulfill({ status: 503, json: {} });
        return route.fulfill({ json: { customer, expiresIn } });
      }
      if (action === "logout") {
        customer = null;
        return route.fulfill({ json: { ok: true } });
      }
      if (action === "login") logins++;
      if (action === "register") registrations++;
      const data = route.request().postDataJSON();
      assert.deepEqual(Object.keys(data), ["returnTo"]);
      destination = data.returnTo;
      return route.fulfill({
        status,
        json: {
          ok: status === 200,
          authorizationUrl: "https://provider.example/" + action,
        },
      });
    });
    await page.route("https://provider.example/**", (route) => {
      customer = { id: "test", firstName: "Айша" };
      return route.fulfill({
        status: 303,
        headers: { Location: origin + destination },
      });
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
        assert.ok(await submit.isEnabled());
        assert.equal(
          await page.locator("form input[type=password]").count(),
          0,
        );
      }
    }
    if (enabled) {
      sessionOutage = true;
      await page.goto(origin + "/account");
      await page.getByRole("heading", { name: "Аккаунт недоступен" }).waitFor();
      sessionOutage = false;
      await page.getByRole("button", { name: "Повторить" }).click();
      await page.waitForURL("**/auth/login");
    }
    await page.goto(origin + "/account/reservations");
    await page.waitForURL("**/auth/login?next=reservations");
    if (enabled) await submit.click();
    else assert.ok(await submit.isDisabled());
    await page
      .getByText(
        enabled
          ? /Сервис аккаунтов недоступен/
          : "Вход не включён для этого сайта",
      )
      .waitFor();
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
    await page.waitForURL((url) => url.pathname.startsWith("/offers/"));
    const original = new URL(page.url()).pathname;
    if (!enabled) {
      assert.ok(
        await page
          .getByRole("button", { name: "Бронирование недоступно" })
          .isDisabled(),
      );
      assert.equal(writes, 0);
      return;
    }

    const guest = page.getByRole("link", { name: "Войти для бронирования" });
    await guest.waitFor();
    await guest.click();
    await page.waitForURL("**/auth/login?next=*");
    assert.equal(new URL(page.url()).searchParams.get("next"), original);
    status = 429;
    await submit.click();
    await page.getByText(/Слишком много/).waitFor();
    status = 200;
    await submit.click();
    await page.waitForURL("**" + original);

    const trigger = page.getByRole("button", {
      name: "Забронировать",
      exact: true,
    });
    await trigger.waitFor();
    const dialog = page.getByRole("dialog");
    await page
      .getByRole("group", { name: "Количество порций" })
      .getByRole("radio", { name: "2", exact: true })
      .check();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await dialog
      .getByRole("heading", { name: "Подтверждение брони" })
      .waitFor();
    await dialog.getByText("2 порции").waitFor();
    await shot("dialog", false);
    await page.keyboard.press("Shift+Tab");
    assert.ok(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => document.activeElement?.textContent === "Забронировать",
    );

    await page.setViewportSize({ width: 320, height: 730 });
    await trigger.click();
    await fits();
    const offerId = original.split("/").at(-1);
    const detail = await page.request.get(origin + "/api/offers/" + offerId);
    const offer = await detail.json();
    const confirmedUnitPrice = offer.price + 50;
    let reservation = {
      id: "248bb27e-e25c-4a7d-8e35-0d986d71e770",
      offerId,
      title: offer.title,
      venue: offer.venue,
      address: offer.address,
      quantity: 2,
      unitPrice: confirmedUnitPrice,
      totalPrice: 2 * confirmedUnitPrice,
      quantityLeft: 1,
      pickupStartsAt: offer.pickupStartsAt,
      endsAt: offer.endsAt,
      createdAt: new Date().toISOString(),
      status: "ACTIVE",
    };
    const attempts = [];
    await page.route("**/api/auth/reservations", async (route) => {
      const request = route.request();
      attempts.push({
        key: request.headers()["idempotency-key"],
        body: request.postDataJSON(),
      });
      if (attempts.length === 1) return route.abort();
      if (attempts.length === 2)
        return route.fulfill({
          status: 409,
          json: { code: "PRICE_CHANGED", currentUnitPrice: confirmedUnitPrice },
        });
      if (attempts.length === 3)
        return route.fulfill({ status: 201, json: reservation });
      return route.fulfill({ status: 409, json: { code: "CONFLICT" } });
    });

    await dialog
      .getByRole("button", { name: "Подтвердить бронирование" })
      .click();
    await dialog.getByText(/Цена изменилась/).waitFor();
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.deepEqual(attempts[0].body, {
      offerId,
      quantity: 2,
      expectedUnitPrice: offer.price,
    });
    await dialog
      .getByRole("button", { name: "Подтвердить новую цену" })
      .click();
    await dialog.getByText("Бронь создана.").waitFor();
    assert.notEqual(attempts[2].key, attempts[0].key);
    assert.equal(attempts[2].body.expectedUnitPrice, confirmedUnitPrice);

    let cancels = 0;
    await page.route("**/api/auth/v2/reservations?**", (route) => {
      const pageNumber = Number(
        new URL(route.request().url()).searchParams.get("page"),
      );
      assert.equal(
        new URL(route.request().url()).searchParams.get("size"),
        "20",
      );
      const item = pageNumber
        ? { ...reservation, id: "old", title: "Старая бронь" }
        : reservation;
      return route.fulfill({
        json: { items: [item], page: pageNumber, size: 20, totalElements: 21 },
      });
    });
    await page.route(
      "**/api/auth/reservations/" + reservation.id + "/cancel",
      (route) => {
        cancels++;
        reservation = { ...reservation, status: "CANCELLED" };
        return route.fulfill({ json: reservation });
      },
    );
    await dialog.getByRole("link", { name: "Мои бронирования" }).click();
    await page.getByRole("tab", { name: "Активные (2)" }).waitFor();
    const bookings = page.getByRole("tabpanel");
    await bookings.getByRole("link", { name: /^Старая бронь/ }).waitFor();
    await bookings
      .getByRole("link")
      .filter({ has: page.getByText(reservation.title, { exact: true }) })
      .click();
    await page.getByRole("button", { name: "Отменить бронирование" }).click();
    assert.equal(cancels, 0);
    await page.getByRole("button", { name: "Подтвердить отмену" }).click();
    await page.getByText("Отменено", { exact: true }).waitFor();
    assert.equal(cancels, 1);
    await page.goto(origin + original);
    await page.route("**/api/offers/" + offerId, (route) =>
      route.fulfill({ json: { ...offer, quantityLeft: 0 } }),
    );
    await trigger.click();
    await dialog
      .getByRole("button", { name: "Подтвердить бронирование" })
      .click();
    await dialog
      .getByRole("alert")
      .filter({ hasText: "Все порции разобрали" })
      .waitFor();
    assert.notEqual(attempts[3].key, attempts[2].key);
    await dialog.getByRole("link", { name: "Мои бронирования" }).click();
    await page
      .getByRole("navigation", { name: "Разделы аккаунта" })
      .getByRole("link", { name: "Настройки" })
      .click();
    await page.getByRole("button", { name: "Выйти из аккаунта" }).click();
    await page.waitForURL("**/offers");

    await page.goto(origin + "/auth/login?error=cancelled&next=reservations");
    await page
      .getByRole("alert")
      .filter({ hasText: "Вы отменили вход" })
      .waitFor();
    await page.getByRole("link", { name: "Создать аккаунт" }).click();
    await page.waitForURL("**/auth/register?next=reservations");
    await submit.click();
    await page.waitForURL("**/account/reservations");
    assert.equal(registrations, 1);
    await page
      .getByRole("navigation", { name: "Разделы аккаунта" })
      .getByRole("link", { name: "Настройки" })
      .click();
    await page.getByRole("button", { name: "Выйти из аккаунта" }).click();
    await page.waitForURL("**/offers");

    expiresIn = 1;
    let sessionExpired = false;
    await page.route("**/api/auth/session", (route) =>
      route.fulfill({
        json: { customer: sessionExpired ? null : customer, expiresIn },
      }),
    );
    await page.goto(origin + "/auth/login");
    await submit.click();
    await page.waitForURL("**/account");
    await page.getByRole("heading", { name: "Профиль", exact: true }).waitFor();
    sessionExpired = true;
    await page.waitForURL("**/auth/login?error=session");
    assert.equal(writes, 4);
    assert.deepEqual(errors, []);
  },
);
