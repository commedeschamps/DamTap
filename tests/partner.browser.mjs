import { chooseOption } from "./select-option.mjs";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import {
  audience,
  clientId,
  freePort,
  ready,
  start,
  testIdentity,
} from "./support/browser-services.mjs";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const artifacts = resolve(root, "output/playwright/partner");
const host = "127.0.0.1";
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty" });
const hours = Array.from({ length: 7 }, (_, i) => ({
  dayOfWeek: i + 1,
  opensAt: "00:00",
  closesAt: "23:59:59",
}));

async function services(t) {
  const { idp, jvm, cert, trust } = await testIdentity(t, artifacts);
  const media = await mkdtemp(resolve(tmpdir(), "damtap-browser-media-"));
  t.after(() => rm(media, { recursive: true, force: true }));
  const backendPort = await freePort();
  const webPort = await freePort();
  const backend = "http://" + host + ":" + backendPort;
  const web = "http://" + host + ":" + webPort;
  const adminKey = randomUUID();
  const boot = start(
    t,
    jvm("java"),
    [
      "-Djavax.net.ssl.trustStore=" + trust,
      "-Djavax.net.ssl.trustStorePassword=local-test",
      "-jar",
      process.env.DAMTAP_PARTNER_JAR ??
        "backend/target/damtap-backend-0.1.0.jar",
    ],
    resolve(artifacts, "spring.log"),
    {
      SPRING_PROFILES_ACTIVE: "dev",
      SERVER_ADDRESS: host,
      PORT: String(backendPort),
      DB_URL: "jdbc:h2:mem:partner-browser;DB_CLOSE_DELAY=-1",
      DB_USER: "sa",
      DB_PASSWORD: "",
      SEED_DEMO: "false",
      // All browser actors share loopback during this end-to-end run.
      PUBLIC_WRITE_LIMIT: "120",
      OFFER_PHOTOS_DIRECTORY: media,
      ADMIN_API_KEY: adminKey,
      ADMIN_OIDC_SUBJECTS: "admin-user",
      CUSTOMER_JWT_ISSUER: idp.issuer,
      CUSTOMER_JWT_AUDIENCE: audience,
      CUSTOMER_JWT_JWKS_URI: idp.issuer + "/keys",
    },
  );
  await ready(backend + "/actuator/health/readiness", boot);
  const next = start(
    t,
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--hostname",
      host,
      "--port",
      String(webPort),
    ],
    resolve(artifacts, "next.log"),
    {
      BACKEND_URL: backend,
      NEXT_PUBLIC_AUTH_ENABLED: "true",
      AUTH_ORIGIN: web,
      AUTH_OIDC_CLIENT_ID: clientId,
      AUTH_OIDC_CLIENT_SECRET: "local-test",
      CUSTOMER_JWT_ISSUER: idp.issuer,
      CUSTOMER_JWT_AUDIENCE: audience,
      NODE_EXTRA_CA_CERTS: cert,
      DAMTAP_LOCAL_DEV_PORT: String(webPort),
    },
  );
  await ready(web + "/partner", next);
  async function api(
    path,
    { actor = "owner", method = "GET", body, admin = false } = {},
  ) {
    const response = await fetch(backend + "/api" + path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(admin
          ? { "X-Admin-Key": adminKey }
          : { Authorization: "Bearer " + (await idp.token(actor)) }),
      },
    });
    assert.ok(
      response.ok,
      path + " " + response.status + " " + (await response.clone().text()),
    );
    return response.status === 204 ? null : response.json();
  }
  async function restaurant(name, actor) {
    const application = await api("/partner-applications", {
      actor,
      method: "POST",
      body: { venue: name, email: actor + "@example.invalid" },
    });
    return api("/admin/partner-applications/" + application.id + "/approve", {
      method: "POST",
      admin: true,
    });
  }
  return { idp, web, api, restaurant };
}

async function login(
  browser,
  web,
  idp,
  actor,
  viewport = { width: 1440, height: 960 },
) {
  idp.actor(actor);
  const context = await browser.newContext({
    viewport,
    ignoreHTTPSErrors: true,
    reducedMotion: "reduce",
    locale: "ru-KZ",
  });
  const page = await context.newPage();
  await page.goto(web + "/partner");
  await page.getByRole("link", { name: "Войти", exact: true }).click();
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page.waitForURL(web + "/partner");
  page.setDefaultTimeout(12_000);
  return { page, context };
}

async function tab(page, name) {
  await page
    .getByRole("navigation", { name: "Кабинет партнёра" })
    .getByRole("link", { name, exact: true })
    .click();
  await page.getByRole("heading", { level: 1, name }).waitFor();
}
async function saved(page) {
  await page
    .getByRole("status")
    .filter({ hasText: "Изменения сохранены." })
    .waitFor();
}
async function noOverflow(page) {
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= globalThis.innerWidth,
    ),
  );
}

async function recordCount(page, title, amounts) {
  await page.getByRole("link", { name: "Сверить остаток · " + title }).click();
  await page
    .getByLabel("Физически осталось", { exact: true })
    .fill(String(amounts.remaining));
  await page
    .getByLabel("Передано в дар", { exact: true })
    .fill(String(amounts.donated));
  await page
    .getByLabel("Списано", { exact: true })
    .fill(String(amounts.discarded));
  await page.getByLabel("Другое", { exact: true }).fill("0");
  if (amounts.grams !== undefined) {
    await page
      .getByLabel("Вес списанного, г (если измерен)")
      .fill(String(amounts.grams));
  }
  await page.getByRole("button", { name: "Сохранить сверку" }).click();
  await saved(page);
}

async function currentOrders(api, tenant, locationId) {
  const now = Date.now();
  const today = dayFormat.format(now);
  const midnight = Date.parse(today + "T00:00:00+05:00");
  const starts = Math.max(midnight, now - 10_000);
  const endOfDay = midnight + 86_399_000;
  const create = async (title, expiry, actor) => {
    const managed = await api(tenant + "/offers", {
      method: "POST",
      body: {
        locationId,
        title,
        category: "bakery",
        image: "/images/food/chocolate-croissant.webp",
        quantity: 4,
        price: 750,
        oldPrice: 1200,
        minimumPrice: 600,
        pickupStartsAt: new Date(starts).toISOString(),
        endsAt: new Date(expiry).toISOString(),
        pickupInstructions: "У стойки",
        allergens: [],
        pricingMode: "STATIC",
      },
    });
    await api(tenant + "/offers/" + managed.offer.id + "/publish", {
      method: "POST",
    });
    return api("/reservations", {
      actor,
      method: "POST",
      body: { offerId: managed.offer.id, quantity: 2 },
    });
  };
  const expiry = Math.min(now + 20_000, endOfDay);
  const missed = await create("Пирог на самовывоз", expiry, "missed-buyer");
  const picked = await create(
    "Круассаны к выдаче",
    Math.min(now + 2 * 3600_000, endOfDay),
    "buyer",
  );
  const code = await api("/reservations/" + picked.id + "/pickup-code", {
    actor: "buyer",
    method: "POST",
  });
  return { picked, missed, expiry, code: code.code, today };
}

test(
  "partner workflows use real Spring data through OIDC on desktop and mobile",
  { timeout: 180_000 },
  async (t) => {
    const { api, idp, web, restaurant } = await services(t);
    const primary = await restaurant("Пекарня «Тесто»", "owner");
    const alternate = await restaurant("Кафе «Север»", "another");
    const tenant = "/partner/restaurants/" + primary.id;
    await api("/partner/restaurants/" + alternate.id + "/members", {
      actor: "another",
      method: "POST",
      body: { subject: "owner" },
    });
    const main = await api(tenant + "/locations", {
      method: "POST",
      body: {
        name: "Центр",
        district: "Есиль",
        address: "Мәңгілік Ел, 5",
        hours,
      },
    });
    const endOfCurrentDay = Date.parse(
      dayFormat.format(Date.now()) + "T23:59:59+05:00",
    );
    const untilMidnight = endOfCurrentDay - Date.now();
    if (untilMidnight < 60_000) await delay(untilMidnight + 1_500);
    const { picked, missed, expiry, code, today } = await currentOrders(
      api,
      tenant,
      main.id,
    );
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const { page, context } = await login(browser, web, idp, "owner");
    await page
      .getByRole("heading", { name: "Обзор", exact: true })
      .or(page.locator("main").getByRole("alert"))
      .first()
      .waitFor();
    assert.equal(
      await page.getByRole("heading", { level: 1 }).innerText(),
      "Обзор",
      await page.locator("main").innerText(),
    );
    // The dashboard sorts memberships by the server's order and supports changing that selection.
    await chooseOption(
      page,
      page.getByRole("combobox", { name: "Заведение", exact: true }),
      "Пекарня «Тесто»",
    );
    await page.getByRole("button", { name: "Открыть", exact: true }).click();
    await page.waitForURL(
      (url) => url.searchParams.get("restaurant") === primary.id,
    );
    await page
      .getByRole("heading", { name: "Ближайшие выдачи" })
      .first()
      .waitFor();
    await page
      .getByText("Круассаны к выдаче", { exact: true })
      .first()
      .waitFor();
    await noOverflow(page);
    await page.screenshot({
      path: resolve(artifacts, "overview-desktop.png"),
      fullPage: true,
    });

    await tab(page, "Предложения");
    await page.getByRole("link", { name: "Создать", exact: true }).click();
    await page
      .getByLabel("Название", { exact: true })
      .fill("Хлеб на самовывоз");
    await page.getByText("Готовые иллюстрации", { exact: true }).click();
    await page
      .getByRole("button", { name: "Выбрать из списка: Путь к изображению" })
      .click();
    const assets = page.getByRole("dialog", { name: "Путь к изображению" });
    await assets.getByRole("combobox").fill("no-matching-image");
    await assets.getByText("Совпадений нет").waitFor();
    await assets.getByRole("combobox").fill("chocolate-croissant");
    await assets
      .getByRole("option", {
        name: "/images/food/chocolate-croissant.webp",
        exact: true,
      })
      .click();
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 240;
      const paint = canvas.getContext("2d");
      paint.fillStyle = "#bd7445";
      paint.fillRect(0, 0, 240, 240);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await page.getByLabel("Файл фотографии").setInputFiles({
      name: "own-test-photo.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await page.getByText("Фото загружено. Сохраните изменения.").waitFor();
    await page.getByRole("img", { name: "Предпросмотр фото блюда" }).waitFor();
    await page.getByLabel("Базовая цена, ₸").fill("790");
    await page.getByLabel("Обычная цена, ₸").fill("1200");
    await page.getByLabel("Минимальная цена, ₸").fill("650");
    await chooseOption(
      page,
      page.getByRole("combobox", { name: "Приоритет уценки", exact: true }),
      "Меньше списаний",
    );
    await page.getByLabel("Количество порций").fill("4");
    await page.getByLabel("Начало, дата", { exact: true }).fill(today);
    const calendar = page.getByRole("button", {
      name: "Открыть календарь: Начало, дата",
    });
    await calendar.click();
    const datePanel = page.getByRole("dialog", { name: "Начало, дата" });
    const selectedDay = datePanel.getByRole("button", { pressed: true });
    await selectedDay.waitFor();
    await selectedDay.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await datePanel.waitFor({ state: "hidden" });
    assert.equal(
      await page.getByLabel("Начало, дата", { exact: true }).inputValue(),
      today,
    );
    await page
      .getByRole("button", { name: "Выбрать время: Начало, время" })
      .click();
    await page
      .getByRole("dialog", { name: "Начало, время" })
      .getByRole("button", { name: "00:00", exact: true })
      .click();
    await page.getByLabel("Конец, дата", { exact: true }).fill(today);
    await page.getByLabel("Конец, время", { exact: true }).fill("23:59:59");
    await page
      .getByLabel("Безопасно до (необязательно)")
      .fill(today + "T23:59:59");
    await page
      .getByLabel("Инструкция по выдаче")
      .fill("Спросите у сотрудника за стойкой");
    await page.getByRole("button", { name: "Создать черновик" }).click();
    await saved(page);
    await page
      .getByRole("row", { name: /Хлеб на самовывоз/ })
      .getByText(/Безопасно до/)
      .waitFor();
    await page
      .getByRole("link", { name: "Редактировать: Хлеб на самовывоз" })
      .click();
    assert.equal(
      await page.getByLabel("Минимальная цена, ₸").inputValue(),
      "650",
    );
    assert.match(
      await page
        .getByRole("combobox", { name: "Приоритет уценки", exact: true })
        .innerText(),
      /Меньше списаний/,
    );
    assert.ok(
      (
        await page.getByLabel("Безопасно до (необязательно)").inputValue()
      ).startsWith(today + "T23:59:59"),
    );
    await page.getByLabel("Название", { exact: true }).fill("Хлеб и булочки");
    await page.getByRole("button", { name: "Сохранить изменения" }).click();
    await saved(page);
    await page
      .getByRole("link", { name: "Опубликовать: Хлеб и булочки" })
      .click();
    await page
      .getByRole("button", { name: "Опубликовать", exact: true })
      .click();
    await saved(page);
    await page.getByRole("link", { name: "Остаток: Хлеб и булочки" }).click();
    await page.getByLabel("Добавить или убрать порции").fill("2");
    await page.getByRole("button", { name: "Сохранить изменения" }).click();
    await saved(page);
    const pilotOffer = (await api(tenant + "/offers")).items.find(
      ({ offer }) => offer.title === "Хлеб и булочки",
    ).offer;
    const pilotBuyer = await login(browser, web, idp, "pilot-buyer");
    await pilotBuyer.page.goto(web + "/offers/" + pilotOffer.id);
    const pilotDetail = pilotBuyer.page.locator(".detail-summary:visible");
    const followPath = "/api/auth/customer/following/" + primary.id;
    const waitFollowPost = (selected) =>
      pilotBuyer.page.waitForResponse(
        (response) =>
          response.url().includes(followPath) &&
          response.request().method() === "POST" &&
          response.request().postDataJSON()?.selected === selected &&
          response.ok(),
      );
    const followButton = pilotDetail.getByRole("button", {
      name: "Подписаться",
      exact: true,
    });
    await Promise.all([waitFollowPost(true), followButton.click()]);
    const unfollowButton = pilotDetail.getByRole("button", {
      name: "Отписаться",
      exact: true,
    });
    await unfollowButton.waitFor();
    assert.equal(await unfollowButton.getAttribute("aria-pressed"), "true");
    assert.equal(
      (await api("/customer/following/" + primary.id, { actor: "pilot-buyer" }))
        .following,
      true,
    );
    await Promise.all([waitFollowPost(false), unfollowButton.click()]);
    await followButton.waitFor();
    assert.equal(await followButton.getAttribute("aria-pressed"), "false");
    assert.equal(
      (await api("/customer/following/" + primary.id, { actor: "pilot-buyer" }))
        .following,
      false,
    );
    await noOverflow(pilotBuyer.page);
    await pilotBuyer.page
      .getByRole("button", { name: "Забронировать", exact: true })
      .click();
    await pilotBuyer.page
      .getByRole("dialog")
      .getByRole("button", { name: "Подтвердить бронирование" })
      .click();
    await pilotBuyer.page
      .getByText("Бронь создана.", { exact: true })
      .waitFor();
    const pilotBooking = (
      await api("/v2/reservations", { actor: "pilot-buyer" })
    ).items[0];
    assert.equal(pilotBooking.offerId, pilotOffer.id);
    assert.equal(pilotBooking.unitPrice, 790);
    await pilotBuyer.page.goto(
      web + "/account/reservations?selected=" + pilotBooking.id,
    );
    await pilotBuyer.page
      .getByRole("button", { name: "Получить код выдачи" })
      .click();
    const pilotCode = await pilotBuyer.page
      .getByText(/^[A-Za-z0-9_-]{22}$/)
      .innerText();
    await pilotBuyer.context.close();

    await page.getByRole("link", { name: "Цена: Хлеб и булочки" }).click();
    await page.getByLabel("Базовая цена, ₸").fill("725");
    await chooseOption(
      page,
      page.getByRole("combobox", { name: "Приоритет уценки", exact: true }),
      "Максимум выручки",
    );
    await page.getByLabel("Причина изменения").fill("Цена к закрытию");
    await page.getByRole("button", { name: "Сохранить изменения" }).click();
    await saved(page);
    const changed = (await api(tenant + "/offers")).items.find(
      ({ offer }) => offer.title === "Хлеб и булочки",
    );
    assert.match(changed.offer.image, /^\/api\/offer-photos\//);
    const image = await page.request.get(web + changed.offer.image);
    assert.equal(image.status(), 200);
    assert.equal(image.headers()["content-type"], "image/jpeg");
    const optimized = await page.request.get(
      web +
        "/_next/image?" +
        new URLSearchParams({ url: changed.offer.image, w: "640", q: "75" }),
    );
    assert.equal(optimized.status(), 200);
    assert.equal(changed.offer.quantityLeft, 5);
    assert.equal(changed.basePrice, 725);
    assert.equal(changed.pricingPriority, "REVENUE_RECOVERY");
    assert.ok(changed.offer.safeUntil);
    await page
      .getByRole("link", { name: "Заменить фото: Хлеб и булочки" })
      .click();
    const dragPhoto = await page.evaluateHandle((base64) => {
      const decoded = Uint8Array.from(atob(base64), (char) =>
        char.charCodeAt(0),
      );
      const transfer = new DataTransfer();
      transfer.items.add(
        new File([decoded], "replacement.png", { type: "image/png" }),
      );
      return transfer;
    }, png);
    await page
      .getByText("JPEG или PNG, до 4 МБ. Можно перетащить файл сюда.")
      .dispatchEvent("drop", { dataTransfer: dragPhoto });
    await page.getByText("Фото загружено. Сохраните изменения.").waitFor();
    await page.getByRole("button", { name: "Сохранить фото" }).click();
    await saved(page);
    await dragPhoto.dispose();
    const replaced = (await api(tenant + "/offers")).items.find(
      ({ offer }) => offer.id === pilotOffer.id,
    ).offer;
    assert.notEqual(replaced.image, changed.offer.image);
    assert.equal(
      (await page.request.get(web + changed.offer.image)).status(),
      404,
    );
    assert.equal((await page.request.get(web + replaced.image)).status(), 200);

    await tab(page, "Бронирования");
    const pilotRow = page.getByRole("row", { name: /Хлеб и булочки/ });
    await pilotRow.getByRole("link", { name: "Выдать по коду" }).click();
    await page.getByLabel("Код покупателя").fill(pilotCode);
    await page.getByRole("button", { name: "Подтвердить выдачу" }).click();
    await saved(page);
    await pilotRow.getByRole("link", { name: "Записать оплату" }).click();
    await page.getByLabel("Получено, ₸").fill("760");
    await page.getByRole("button", { name: "Записать оплату" }).click();
    await saved(page);
    const pilotPaid = await api("/reservations/" + pilotBooking.id, {
      actor: "pilot-buyer",
    });
    assert.equal(pilotPaid.totalPrice, 790);
    assert.equal(pilotPaid.paidAmountKzt, 760);

    await tab(page, "Предложения");
    await page
      .getByRole("link", { name: "История цен: Хлеб и булочки" })
      .click();
    await page
      .getByRole("heading", { name: "История цен", exact: true })
      .waitFor();
    await page.getByText("Цена к закрытию").waitFor();
    await page
      .getByText(/725\s*₸/)
      .first()
      .waitFor();
    await noOverflow(page);
    const detailTab = await page.context().newPage();
    detailTab.setDefaultTimeout(12_000);
    await detailTab.goto(web + "/offers/" + pilotOffer.id);
    await detailTab
      .locator(".detail-summary:visible")
      .getByText(/Рекомендуем употребить до/)
      .waitFor();
    await detailTab.close();
    await page.getByRole("link", { name: "Снять: Хлеб и булочки" }).click();
    await page.getByRole("button", { name: "Подтвердить снятие" }).click();
    await saved(page);
    await page.getByText("Снято", { exact: true }).waitFor();

    await tab(page, "Бронирования");
    await page
      .getByRole("row", { name: /Круассаны к выдаче/ })
      .getByRole("link", { name: "Выдать по коду" })
      .click();
    await page.getByLabel("Код покупателя").fill(code);
    await page.getByRole("button", { name: "Подтвердить выдачу" }).click();
    await saved(page);
    await page
      .getByRole("row", { name: /Круассаны к выдаче/ })
      .getByText("Выдано", { exact: true })
      .waitFor();
    assert.equal(
      (await api(tenant + "/reservations?status=PICKED_UP")).items.find(
        ({ id }) => id === picked.id,
      )?.id,
      picked.id,
    );

    const pickedRow = page.getByRole("row", { name: /Круассаны к выдаче/ });
    await pickedRow.getByText("Оплата не записана").waitFor();
    await pickedRow.getByRole("link", { name: "Записать оплату" }).click();
    await page.getByLabel("Получено, ₸").fill("0");
    await page.getByRole("button", { name: "Записать оплату" }).click();
    await saved(page);
    await pickedRow.getByText("Получено 0 ₸").waitFor();
    await pickedRow.getByRole("link", { name: "Исправить оплату" }).click();
    await page.getByLabel("Получено, ₸").fill("1300");
    await page.getByLabel("Причина исправления").fill("Проверили кассу");
    await page.getByRole("button", { name: "Сохранить исправление" }).click();
    await saved(page);
    await pickedRow.getByText(/Получено 1\s*300 ₸/).waitFor();
    const paid = await api("/reservations/" + picked.id, { actor: "buyer" });
    assert.equal(paid.totalPrice, 1500);
    assert.equal(paid.paidAmountKzt, 1300);

    const buyerSession = await login(browser, web, idp, "buyer", {
      width: 390,
      height: 844,
    });
    await buyerSession.page.goto(
      web + "/account/reservations?tab=history&selected=" + picked.id,
    );
    await buyerSession.page.getByText(/Заведение записало 1\s*300 ₸/).waitFor();
    await buyerSession.page
      .getByText("Подтверждённая сумма брони", { exact: true })
      .waitFor();
    await noOverflow(buyerSession.page);
    await buyerSession.context.close();

    await tab(page, "Настройки");
    await page.getByRole("link", { name: "Добавить точку" }).click();
    await page.getByLabel("Название точки").fill("Вторая точка");
    await page.getByLabel("Район", { exact: true }).fill("Алматы");
    await page.getByLabel("Адрес", { exact: true }).fill("Абая, 2");
    await page
      .getByLabel("Понедельник, открытие", { exact: true })
      .fill("10:00");
    await page
      .getByLabel("Понедельник, закрытие", { exact: true })
      .fill("18:00");
    await page.getByRole("button", { name: "Сохранить точку" }).click();
    await saved(page);
    await page.getByText("Вторая точка", { exact: true }).waitFor();
    await page
      .getByRole("row", { name: /Центр/ })
      .getByRole("link", { name: "Редактировать" })
      .click();
    assert.equal(
      await page
        .getByLabel("Понедельник, закрытие", { exact: true })
        .inputValue(),
      "23:59:59",
    );
    await page.getByLabel("Адрес", { exact: true }).fill("Мәңгілік Ел, 7");
    await page.getByRole("button", { name: "Сохранить точку" }).click();
    await saved(page);
    await page.getByRole("row", { name: /Мәңгілік Ел, 7/ }).waitFor();
    const updated = (await api(tenant + "/locations")).items.find(
      ({ id }) => id === main.id,
    );
    assert.equal(updated.address, "Мәңгілік Ел, 7");
    assert.equal(updated.hours[0].closesAt, "23:59:59");
    await page
      .getByLabel("Идентификатор сотрудника (OIDC subject)")
      .fill("staff");
    await page.getByRole("button", { name: "Выдать доступ" }).click();
    await saved(page);
    await page.getByRole("row", { name: /staff/ }).waitFor();

    const staff = await login(browser, web, idp, "staff", {
      width: 390,
      height: 844,
    });
    await staff.page
      .getByText("Сотрудник", { exact: true })
      .filter({ visible: true })
      .waitFor();
    await staff.page.keyboard.press("Tab");
    assert.equal(
      await staff.page.locator(":focus").textContent(),
      "К содержимому",
    );
    await tab(staff.page, "Настройки");
    assert.equal(await staff.page.getByText("Добавить точку").count(), 0);
    assert.equal(
      await staff.page.getByRole("heading", { name: "Сотрудники" }).count(),
      0,
    );
    await tab(staff.page, "Аналитика");
    await staff.page
      .getByRole("heading", { name: "Лучшие предложения" })
      .waitFor();
    await noOverflow(staff.page);
    await staff.page.screenshot({
      path: resolve(artifacts, "analytics-mobile.png"),
      fullPage: true,
    });
    for (const width of [320, 820, 1023, 1024]) {
      await staff.page.setViewportSize({ width, height: 1024 });
      await noOverflow(staff.page);
    }
    await staff.context.close();

    await page
      .getByRole("row", { name: /staff/ })
      .getByText("Отозвать")
      .click();
    await page.getByRole("button", { name: "Подтвердить отзыв" }).click();
    await page.getByRole("row", { name: /staff/ }).waitFor({ state: "hidden" });
    assert.equal(
      (await api(tenant + "/members")).items.some(
        ({ subject }) => subject === "staff",
      ),
      false,
    );

    if (expiry > Date.now()) await delay(expiry - Date.now() + 250);
    await tab(page, "Бронирования");
    await chooseOption(
      page,
      page.getByRole("combobox", { name: "Статус", exact: true }),
      "Истекло",
    );
    await page.getByRole("button", { name: "Найти" }).click();
    await page
      .getByRole("row", { name: /Пирог на самовывоз/ })
      .getByRole("link", { name: "Неявка" })
      .click();
    await page.getByRole("button", { name: "Отметить неявку" }).click();
    await saved(page);
    assert.equal(
      (await api(tenant + "/reservations?status=NO_SHOW")).items[0].id,
      missed.id,
    );

    await api(tenant + "/offers/" + picked.offerId + "/withdraw", {
      method: "POST",
    });
    await tab(page, "Закрытие дня");
    await recordCount(page, "Круассаны к выдаче", {
      remaining: 1,
      donated: 0,
      discarded: 1,
      grams: 240,
    });
    await recordCount(page, "Пирог на самовывоз", {
      remaining: 2,
      donated: 2,
      discarded: 0,
    });
    await recordCount(page, "Хлеб и булочки", {
      remaining: 2,
      donated: 1,
      discarded: 2,
      grams: 410,
    });
    await page.getByLabel("Оплата и остатки сверены.").check();
    await page.getByRole("button", { name: "Подтвердить закрытие" }).click();
    await page.getByText("День закрыт", { exact: true }).first().waitFor();
    const closed = await api(
      tenant + "/closeouts/" + dayFormat.format(Date.now()),
    );
    assert.equal(closed.closed, true);
    assert.equal(closed.orders.recordedKzt, 2060);
    assert.equal(closed.orders.noShow, 1);
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 960 });
      await noOverflow(page);
      await page.evaluate(() => globalThis.scrollTo(0, 0));
      await page.screenshot({
        path: resolve(artifacts, "closeout-" + width + ".png"),
        fullPage: true,
      });
    }

    await tab(page, "Аналитика");
    await page.getByRole("heading", { name: "Исходы бронирований" }).waitFor();
    await page
      .getByLabel("С даты", { exact: true })
      .fill(dayFormat.format(Date.now()));
    await page
      .getByLabel("По дату включительно", { exact: true })
      .fill(dayFormat.format(Date.now()));
    await page.getByRole("button", { name: "Показать", exact: true }).click();
    await page.waitForURL((url) => url.searchParams.has("through"));
    await page.getByRole("heading", { name: "Лучшие предложения" }).waitFor();
    const operations = page
      .getByRole("heading", { name: "Результаты выдачи" })
      .locator("xpath=ancestor::section[1]")
      .locator("dl")
      .first();
    await operations.getByText(/2\s*060 ₸/).waitFor();
    await operations.getByText("0,65 кг").waitFor();
    await operations.getByText(/21,4\s*%/).waitFor();
    const audit = await api(
      tenant +
        "/analytics/operations?" +
        new URLSearchParams({
          from: today,
          to: dayFormat.format(Date.now() + 86_400_000),
        }),
    );
    assert.equal(audit.metrics.payments.reservationSnapshotKzt, 3790);
    assert.equal(audit.metrics.food.remaining, 5);
    assert.equal(audit.metrics.food.donated, 3);
    assert.equal(audit.metrics.food.discarded, 3);
    assert.equal(audit.metrics.food.wasteGrams, 650);
    assert.equal(audit.metrics.food.balanced, 3);
    assert.equal(audit.cohorts[0].pricingMode, "STATIC");

    const exportLink = page.getByRole("link", { name: "Скачать CSV" });
    const exportHref = await exportLink.getAttribute("href");
    assert.ok(exportHref?.startsWith("/api/auth/partner/restaurants/"));
    const csvResponse = await page.request.get(web + exportHref);
    assert.equal(csvResponse.status(), 200);
    assert.match(csvResponse.headers()["content-type"], /text\/csv/i);
    assert.match(
      csvResponse.headers()["content-disposition"],
      /attachment.*damtap-operations-.*\.csv/,
    );
    assert.match(csvResponse.headers()["cache-control"], /no-store/);
    const csvText = await csvResponse.text();
    assert.match(csvText, /from,to,time_zone,location_id,cohort/);
    assert.match(csvText, /,ALL,/);
    assert.match(csvText, /,STATIC,/);
    assert.match(csvText, /,3790,/);
    assert.match(csvText, /,650,/);

    await chooseOption(
      page,
      page.getByRole("combobox", { name: "Точка", exact: true }).first(),
      "Вторая точка",
    );
    await page.getByRole("button", { name: "Применить", exact: true }).click();
    await page.getByText("В отчёте пока нет записей.").waitFor();
    await chooseOption(
      page,
      page.getByRole("combobox", { name: "Заведение", exact: true }),
      "Кафе «Север»",
    );
    await page.getByRole("button", { name: "Открыть", exact: true }).click();
    await page
      .getByText("Сотрудник", { exact: true })
      .filter({ visible: true })
      .waitFor();
    await noOverflow(page);
    assert.deepEqual(
      await page.evaluate(() =>
        [localStorage, sessionStorage].flatMap((store) =>
          Object.keys(store).filter((key) => /token|bearer/i.test(key)),
        ),
      ),
      [],
    );
    await page.goto(web + "/account");
    await page.getByRole("link", { name: "Кабинет партнёра" }).waitFor();
    await page.screenshot({
      path: resolve(artifacts, "account-partner.png"),
      fullPage: true,
    });
    const cookie = (await context.cookies(web)).find(
      ({ name }) => name === "damtap-session",
    );
    assert.ok(cookie?.httpOnly);
    await context.close();
    const outsider = await login(browser, web, idp, "outsider");
    await outsider.page
      .getByRole("heading", { name: "У аккаунта нет доступа к заведению" })
      .waitFor();
    await outsider.page.goto(web + "/admin");
    await outsider.page
      .getByRole("heading", { name: "У аккаунта нет прав администратора" })
      .waitFor();
    await outsider.page.goto(web + "/account");
    await outsider.page
      .getByRole("heading", { name: "Профиль", exact: true })
      .waitFor();
    assert.equal(
      await outsider.page
        .getByRole("link", { name: "Кабинет партнёра" })
        .count(),
      0,
    );
    await outsider.context.close();

    idp.actor("applicant");
    const applicantCtx = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      ignoreHTTPSErrors: true,
      reducedMotion: "reduce",
      locale: "ru-KZ",
    });
    const applicantPage = await applicantCtx.newPage();
    applicantPage.setDefaultTimeout(12_000);
    await applicantPage.goto(web + "/auth/login?next=%2F%23business");
    await applicantPage
      .getByRole("button", { name: "Войти", exact: true })
      .click();
    await applicantPage.waitForURL((url) => url.pathname === "/");
    await applicantPage
      .locator("#business")
      .getByRole("button", { name: "Условия подключения" })
      .click();
    const dialog = applicantPage.getByRole("dialog");
    await dialog.getByLabel("Название заведения").fill("Кофейня «Рассвет»");
    await dialog
      .getByLabel("Контактная почта")
      .fill("applicant@example.invalid");
    await dialog.getByRole("button", { name: "Отправить заявку" }).click();
    await dialog.getByText(/Заявка отправлена/).waitFor();
    await applicantCtx.close();

    idp.actor("admin-user");
    const adminCtx = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      ignoreHTTPSErrors: true,
      reducedMotion: "reduce",
      locale: "ru-KZ",
    });
    const adminPage = await adminCtx.newPage();
    adminPage.setDefaultTimeout(12_000);
    await adminPage.goto(web + "/admin");
    await adminPage
      .locator("#main")
      .getByRole("link", { name: "Войти", exact: true })
      .click();
    await adminPage.getByRole("button", { name: "Войти", exact: true }).click();
    await adminPage.waitForURL(web + "/admin");
    await adminPage.getByRole("link", { name: "Заявки партнёров" }).click();
    const row = adminPage.getByRole("row", { name: /Кофейня «Рассвет»/ });
    await row.waitFor();
    await noOverflow(adminPage);
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await noOverflow(adminPage);
    await adminPage.setViewportSize({ width: 1440, height: 960 });
    await row.getByRole("link", { name: "Кофейня «Рассвет»" }).click();
    await adminPage.getByRole("button", { name: "Одобрить" }).click();
    await adminPage
      .getByRole("dialog")
      .getByRole("button", { name: "Подтвердить" })
      .click();
    await adminPage.getByText("Одобрено", { exact: true }).waitFor();
    await adminPage.goto(
      web + "/admin?section=reservations&id=" + pilotBooking.id,
    );
    const adminReceipt = adminPage.getByRole("main");
    await adminReceipt
      .getByText("Получено при выдаче", { exact: true })
      .waitFor();
    await adminReceipt.getByText("760 ₸", { exact: true }).waitFor();
    await adminCtx.close();
  },
);
