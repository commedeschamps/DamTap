import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium } from "playwright";
import { literal, marketplace } from "./support/marketplace-environment.mjs";

const venue = "Пекарня «Сквозной сценарий»";
const title = "Хлеб для самовывоза";
const location = "Точка на Абая";
const amount = 725;
const localTime = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Almaty",
});
const dayTime = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty" });
const weekdays = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье",
];

function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

function link(page, name) {
  return page.getByRole("link", { name, exact: true });
}

async function login(t, browser, { idp, web }, actor, mode = "login") {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true, // The local fixture generates a new certificate each run.
    reducedMotion: "reduce",
  });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  await page.goto(web + "/auth/" + mode);
  idp.actor(actor);
  await button(page, mode === "register" ? "Создать аккаунт" : "Войти").click();
  await page.waitForURL(web + "/account");
  const session = await context.request.get(web + "/api/auth/session");
  assert.equal((await session.json()).customer.id, actor);
  return page;
}

async function tab(page, name) {
  await link(
    page.getByRole("navigation", { name: "Кабинет партнёра" }),
    name,
  ).click();
  await page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
}

async function saved(page) {
  await page
    .getByRole("status")
    .filter({ hasText: "Изменения сохранены." })
    .waitFor();
}

async function apply(merchant, web) {
  await merchant.goto(web + "/#business");
  await button(merchant, "Условия подключения").click();
  const dialog = merchant.getByRole("dialog");
  await dialog.getByLabel("Название заведения").fill(venue);
  await dialog.getByLabel("Контактная почта").fill("merchant@example.invalid");
  await button(dialog, "Отправить заявку").click();
  await dialog.getByText(/Заявка отправлена/).waitFor();
}

async function createLocation(merchant, web) {
  await merchant.goto(web + "/partner");
  await tab(merchant, "Настройки");
  await link(merchant, "Добавить точку").click();
  await merchant.getByLabel("Название точки").fill(location);
  await merchant.getByLabel("Район", { exact: true }).fill("Алматы");
  await merchant.getByLabel("Адрес", { exact: true }).fill("Абая, 2");
  for (const day of weekdays) {
    await merchant
      .getByLabel(day + ", открытие", { exact: true })
      .fill("00:00");
    await merchant
      .getByLabel(day + ", закрытие", { exact: true })
      .fill("23:59:59");
  }
  await button(merchant, "Сохранить точку").click();
  await saved(merchant);
}

async function publish(merchant, starts, ends) {
  await tab(merchant, "Предложения");
  await link(merchant, "Создать").click();
  await merchant.getByLabel("Название", { exact: true }).fill(title);
  await button(merchant, "Выбрать из списка: Путь к изображению").click();
  await merchant
    .getByRole("option", {
      name: "/images/food/chocolate-croissant.webp",
      exact: true,
    })
    .click();
  await merchant.getByLabel("Базовая цена, ₸").fill("790");
  await merchant.getByLabel("Обычная цена, ₸").fill("1200");
  await merchant.getByLabel("Минимальная цена, ₸").fill("650");
  await merchant.getByLabel("Количество порций").fill("2");
  for (const [label, timestamp] of [
    ["Начало", starts],
    ["Конец", ends],
  ]) {
    const [date, time] = localTime.format(timestamp).split(" ");
    await merchant.getByLabel(label + ", дата", { exact: true }).fill(date);
    await merchant.getByLabel(label + ", время", { exact: true }).fill(time);
  }
  await merchant.getByLabel("Инструкция по выдаче").fill("У стойки");
  await button(merchant, "Создать черновик").click();
  await saved(merchant);
}

async function issue(customer, reservation) {
  const response = customer.waitForResponse((response) =>
    response.url().endsWith("/" + reservation + "/pickup-code"),
  );
  await button(customer, "Получить код выдачи").click();
  const result = await response;
  assert.equal(result.status(), 200);
  const { code } = await result.json();
  await customer.getByText(code, { exact: true }).waitFor();
  return code;
}

function reservationState(db, id) {
  return JSON.parse(
    db.query(
      "SELECT json_build_object('status', status, 'price', unit_price, " +
        "'customer', customer_id, 'hasCode', pickup_code_hash IS NOT NULL, " +
        "'picked', picked_up_at IS NOT NULL, 'cancelled', cancelled_at IS NOT NULL)" +
        " FROM reservations WHERE id = " +
        literal(id),
    ),
  );
}

async function windowToday() {
  let now = Date.now();
  let midnight = Date.parse(dayTime.format(now) + "T00:00:00+05:00");
  // Partner pickup windows must fit within one local operating day.
  if (midnight + 86_340_000 - now < 120_000) {
    await delay(midnight + 86_400_000 - now + 1000);
    now = Date.now();
    midnight = Date.parse(dayTime.format(now) + "T00:00:00+05:00");
  }
  return {
    starts: Math.max(now - 60_000, midnight),
    ends: Math.min(now + 2 * 3600_000, midnight + 86_340_000),
  };
}

test(
  "marketplace journey with three browser sessions and PostgreSQL",
  {
    timeout: 300_000,
  },
  async (t) => {
    const environment = await marketplace(t);
    const { db, web, idp, backend } = environment;
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const merchant = await login(
      t,
      browser,
      environment,
      "merchant",
      "register",
    );
    const admin = await login(t, browser, environment, "administrator");
    const customer = await login(
      t,
      browser,
      environment,
      "customer",
      "register",
    );

    await apply(merchant, web);
    const application = db.query(
      "SELECT id FROM partner_applications WHERE applicant_id = 'merchant'",
    );
    assert.ok(application);
    assert.equal(db.query("SELECT count(*) FROM restaurants"), "0");

    await customer.goto(web + "/admin");
    await customer
      .getByRole("alert")
      .getByText("У аккаунта нет прав администратора")
      .waitFor();
    await admin.goto(web + "/admin");
    const row = admin.getByRole("row").filter({ hasText: venue });
    await button(row, "Одобрить").click();
    await row.getByText("Одобрено: " + venue, { exact: true }).waitFor();
    const restaurant = db.query(
      "SELECT restaurant_id FROM restaurant_members m JOIN restaurants r" +
        " ON r.id = m.restaurant_id WHERE m.subject = 'merchant' AND m.role = 'OWNER'" +
        " AND r.application_id = " +
        literal(application),
    );
    assert.ok(restaurant);

    await createLocation(merchant, web);
    const locationId = db.query(
      "SELECT id FROM restaurant_locations WHERE restaurant_id = " +
        literal(restaurant) +
        " AND name = " +
        literal(location),
    );
    assert.ok(locationId);
    assert.equal(
      db.query(
        "SELECT count(*) FROM location_hours WHERE location_id = " +
          literal(locationId),
      ),
      "7",
    );

    const { starts, ends } = await windowToday();
    await publish(merchant, starts, ends);
    const offer = db.query(
      "SELECT id FROM offers WHERE title = " + literal(title),
    );
    const offerRow = " FROM offers WHERE id = " + literal(offer);
    const orders = " FROM reservations WHERE offer_id = " + literal(offer);
    assert.equal(db.query("SELECT publication_state" + offerRow), "DRAFT");
    assert.equal(db.query("SELECT location_id" + offerRow), locationId);
    assert.equal((await fetch(backend + "/api/offers/" + offer)).status, 404);
    await link(merchant, "Опубликовать: " + title).click();
    await button(merchant, "Опубликовать").click();
    await saved(merchant);
    assert.equal(db.query("SELECT publication_state" + offerRow), "PUBLISHED");
    assert.equal(db.query("SELECT quantity_left" + offerRow), "2");

    await customer.goto(web + "/offers?q=" + encodeURIComponent(title));
    await link(customer, "Подробнее о предложении: " + title).click();
    await customer.getByRole("heading", { name: title, exact: true }).waitFor();
    await customer.getByText("У стойки", { exact: true }).waitFor();
    assert.equal(await customer.getByText(/приведены для примера/).count(), 0);
    await button(customer, "Забронировать").click();
    await customer.getByRole("dialog").waitFor();

    await link(merchant, "Цена: " + title).click();
    await merchant.getByLabel("Базовая цена, ₸").fill(String(amount));
    await merchant.getByLabel("Причина изменения").fill("Уточнение цены");
    await button(merchant, "Сохранить изменения").click();
    await saved(merchant);
    assert.equal(db.query("SELECT price" + offerRow), String(amount));

    await button(customer, "Подтвердить бронирование").click();
    await customer
      .getByRole("alert")
      .filter({ hasText: "Цена изменилась" })
      .waitFor();
    assert.equal(db.query("SELECT count(*)" + orders), "0");
    assert.equal(db.query("SELECT quantity_left" + offerRow), "2");

    const confirmed = customer.waitForResponse(
      (response) =>
        response.url() === web + "/api/auth/reservations" &&
        response.status() === 201,
    );
    await button(customer, "Подтвердить новую цену").click();
    const receipt = await confirmed;
    const { id } = await receipt.json();
    const payload = receipt.request().postDataJSON();
    const key = receipt.request().headers()["idempotency-key"];
    assert.equal(payload.expectedUnitPrice, amount);
    assert.deepEqual(reservationState(db, id), {
      status: "ACTIVE",
      price: amount,
      customer: "customer",
      hasCode: false,
      picked: false,
      cancelled: false,
    });
    assert.equal(db.query("SELECT quantity_left" + offerRow), "1");

    const replay = await customer
      .context()
      .request.post(web + "/api/auth/reservations", {
        headers: {
          Origin: web,
          "X-DamTap-Request": "auth",
          "Idempotency-Key": key,
        },
        data: payload,
      });
    assert.equal(replay.status(), 201);
    assert.equal((await replay.json()).id, id);
    assert.equal(db.query("SELECT count(*)" + orders), "1");
    assert.equal(db.query("SELECT quantity_left" + offerRow), "1");

    await link(customer, "Мои бронирования").click();
    await customer.locator("[id=reservation-" + id + "]").click();
    const code = await issue(customer, id);
    assert.equal(reservationState(db, id).hasCode, true);
    assert.equal(
      db.query(
        "SELECT pickup_code_hash FROM reservations WHERE id = " +
          literal(id) +
          " AND pickup_code_hash = " +
          literal(code),
      ),
      "",
    );

    const tenant = "/partner/restaurants/" + restaurant;
    await tab(merchant, "Бронирования");
    const order = merchant.getByRole("row").filter({ hasText: title });
    await link(order, "Выдать по коду").click();
    const invalidCode = (code.startsWith("a") ? "b" : "a") + code.slice(1);
    await merchant.getByLabel("Код покупателя").fill(invalidCode);
    await button(merchant, "Подтвердить выдачу").click();
    await merchant
      .getByRole("alert")
      .filter({ hasText: "Код получения не подходит" })
      .waitFor();
    assert.equal(reservationState(db, id).status, "ACTIVE");
    assert.equal(reservationState(db, id).hasCode, true);
    await merchant.getByLabel("Код покупателя").fill(code);
    await button(merchant, "Подтвердить выдачу").click();
    await saved(merchant);
    await order.getByText("Выдано", { exact: true }).waitFor();
    assert.deepEqual(reservationState(db, id), {
      status: "PICKED_UP",
      price: amount,
      customer: "customer",
      hasCode: false,
      picked: true,
      cancelled: false,
    });
    assert.equal(db.query("SELECT quantity_left" + offerRow), "1");

    await customer.goto(web + "/account/reservations?tab=history");
    await customer.getByText("Получено", { exact: true }).waitFor();
    await customer.getByText(title, { exact: true }).waitFor();
    await tab(merchant, "Аналитика");
    const kpis = merchant.getByRole("region", { name: "Показатели за период" });
    for (const label of ["Бронирования", "Выдано порций"]) {
      await kpis
        .locator("dl > div")
        .filter({ hasText: label })
        .getByText("1", { exact: true })
        .waitFor();
    }
    await kpis.getByText(/725/).waitFor();
    await customer.goto(web + "/offers/" + offer);
    await customer
      .getByRole("status")
      .filter({ hasText: "Осталось порций: 1" })
      .waitFor();

    await checkExceptions(environment, {
      tenant,
      offer,
      id,
      offerRow,
      orders,
      locationId,
    });
  },
);

async function checkExceptions(
  { backend, db, idp, web },
  { tenant, offer, id, offerRow, orders, locationId },
) {
  const body = { offerId: offer, quantity: 1, expectedUnitPrice: amount };
  const expiredSession = await fetch(web + "/api/auth/reservations", {
    method: "POST",
    headers: {
      Cookie: "damtap-session=unknown",
      Origin: web,
      "X-DamTap-Request": "auth",
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID(),
    },
    body: JSON.stringify(body),
  });
  assert.equal(expiredSession.status, 401);
  assert.equal(db.query("SELECT quantity_left" + offerRow), "1");

  const tokens = Object.fromEntries(
    await Promise.all(
      ["customer", "merchant", "contender"].map(async (actor) => [
        actor,
        await idp.token(actor),
      ]),
    ),
  );
  function api(actor, path, data, key) {
    return fetch(backend + "/api" + path, {
      method: data === undefined ? "GET" : "POST",
      headers: {
        Authorization: "Bearer " + tokens[actor],
        ...(data === undefined ? {} : { "Content-Type": "application/json" }),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  }
  async function expect(response, status) {
    assert.equal(response.status, status, await response.clone().text());
    return response;
  }
  await expect(
    await api("customer", "/administration/partner-applications"),
    403,
  );
  // Tenant-scoped lookups conceal restaurants from non-members.
  await expect(await api("customer", tenant + "/offers"), 404);
  await expect(await api("contender", "/reservations/" + id), 404);

  const [a, b] = await Promise.all([
    api("customer", "/reservations", body, randomUUID()),
    api("contender", "/reservations", body, randomUUID()),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  const winner = a.status === 201 ? "customer" : "contender";
  const last = await (winner === "customer" ? a : b).json();
  assert.equal(db.query("SELECT quantity_left" + offerRow), "0");
  assert.equal(db.query("SELECT count(*)" + orders), "2");
  assert.equal(reservationState(db, last.id).customer, winner);

  const order = "/reservations/" + last.id;
  const codeResponse = await expect(
    await api(winner, order + "/pickup-code", {}),
    200,
  );
  const { code } = await codeResponse.json();
  const [cancel, pickup] = await Promise.all([
    api(winner, order + "/cancel", {}),
    api("merchant", tenant + order + "/pickup", { code }),
  ]);
  assert.deepEqual([cancel.status, pickup.status].sort(), [200, 409]);
  const cancelled = cancel.status === 200;
  assert.deepEqual(reservationState(db, last.id), {
    status: cancelled ? "CANCELLED" : "PICKED_UP",
    price: amount,
    customer: winner,
    hasCode: false,
    cancelled,
    picked: !cancelled,
  });
  assert.equal(
    db.query("SELECT quantity_left" + offerRow),
    cancelled ? "1" : "0",
  );

  // A short offer creates a genuinely expired code using the application's clock.
  const { starts, ends } = await windowToday();
  const expiry = Math.min(Date.now() + 8_000, ends);
  const short = await expect(
    await api("merchant", tenant + "/offers", {
      locationId,
      title: "Короткое окно выдачи",
      category: "bakery",
      image: "/images/food/chocolate-croissant.webp",
      quantity: 1,
      price: amount,
      oldPrice: 1200,
      minimumPrice: 650,
      pickupStartsAt: new Date(starts).toISOString(),
      endsAt: new Date(expiry).toISOString(),
      pickupInstructions: "У стойки",
      allergens: [],
      pricingMode: "STATIC",
    }),
    201,
  );
  const shortId = (await short.json()).offer.id;
  await expect(
    await api("merchant", tenant + "/offers/" + shortId + "/publish", {}),
    200,
  );
  const reserved = await expect(
    await api(
      "customer",
      "/reservations",
      { ...body, offerId: shortId },
      randomUUID(),
    ),
    201,
  );
  const shortReservation = (await reserved.json()).id;
  const shortOrder = "/reservations/" + shortReservation;
  const issued = await expect(
    await api("customer", shortOrder + "/pickup-code", {}),
    200,
  );
  const expired = await issued.json();
  await delay(Math.max(0, expiry - Date.now()) + 250);
  await expect(await api("customer", shortOrder + "/pickup-code", {}), 409);
  await expect(
    await api("merchant", tenant + shortOrder + "/pickup", expired),
    409,
  );
  assert.equal(
    (await (await expect(await api("customer", shortOrder), 200)).json())
      .status,
    "EXPIRED",
  );
  assert.deepEqual(reservationState(db, shortReservation), {
    status: "ACTIVE",
    price: amount,
    customer: "customer",
    hasCode: true,
    picked: false,
    cancelled: false,
  });
  assert.equal(
    db.query("SELECT quantity_left FROM offers WHERE id = " + literal(shortId)),
    "0",
  );
}
