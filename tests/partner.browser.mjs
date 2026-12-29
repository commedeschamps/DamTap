import { chooseOption } from "./select-option.mjs";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:https";
import { createServer as tcp } from "node:net";
import {
  createWriteStream,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const artifacts = resolve(root, "output/playwright/partner");
const host = "127.0.0.1";
const clientId = "partner-browser";
const audience = "partner-spring";
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty" });
const hours = Array.from({ length: 7 }, (_, i) => ({
  dayOfWeek: i + 1,
  opensAt: "00:00",
  closesAt: "23:59:59",
}));

async function listen(server) {
  await new Promise((done, reject) =>
    server.once("error", reject).listen(0, host, done),
  );
  return server.address().port;
}

async function freePort() {
  const server = tcp();
  const port = await listen(server);
  await new Promise((done) => server.close(done));
  return port;
}

function start(t, command, args, name, env) {
  const log = createWriteStream(resolve(artifacts, name + ".log"));
  const child = spawn(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  t.after(() => child.kill());
  return child;
}

async function ready(url, child) {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(1000),
    }).catch(() => null);
    if (response?.ok) return;
    await delay(250);
  }
  throw Error("Service unavailable: " + url);
}

async function identity(t, cert, key) {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = {
    ...(await exportJWK(publicKey)),
    alg: "RS256",
    kid: "partner-test",
  };
  const flows = new Map();
  let actor = "owner";
  let issuer;
  function sign(subject, target, claims = {}) {
    return new SignJWT({
      email: subject + "@example.invalid",
      email_verified: true,
      ...claims,
    })
      .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
      .setIssuer(issuer)
      .setSubject(subject)
      .setAudience(target)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);
  }
  const server = createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    (request, response) => {
      void (async () => {
        const { pathname, searchParams } = new URL(request.url, issuer);
        const send = (data) => {
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify(data));
        };
        if (pathname === "/.well-known/openid-configuration") {
          return send({
            issuer,
            authorization_endpoint: issuer + "/authorize",
            token_endpoint: issuer + "/token",
            jwks_uri: issuer + "/keys",
            response_types_supported: ["code"],
            subject_types_supported: ["public"],
            id_token_signing_alg_values_supported: ["RS256"],
            token_endpoint_auth_methods_supported: ["client_secret_basic"],
            code_challenge_methods_supported: ["S256"],
          });
        }
        if (pathname === "/keys") return send({ keys: [jwk] });
        if (pathname === "/authorize") {
          const code = randomUUID();
          flows.set(code, { params: searchParams, actor });
          const callback = new URL(searchParams.get("redirect_uri"));
          callback.searchParams.set("code", code);
          callback.searchParams.set("state", searchParams.get("state"));
          response.writeHead(302, { Location: callback.href }).end();
          return;
        }
        if (pathname === "/token") {
          const chunks = [];
          for await (const chunk of request) chunks.push(chunk);
          const form = new URLSearchParams(Buffer.concat(chunks).toString());
          const code = form.get("code");
          const flow = flows.get(code);
          flows.delete(code);
          assert.ok(flow);
          assert.equal(
            createHash("sha256")
              .update(form.get("code_verifier"))
              .digest("base64url"),
            flow.params.get("code_challenge"),
          );
          return send({
            access_token: await sign(flow.actor, audience),
            id_token: await sign(flow.actor, clientId, {
              nonce: flow.params.get("nonce"),
              given_name: "Алексей",
            }),
            expires_in: 600,
            token_type: "Bearer",
          });
        }
        response.writeHead(404).end();
      })().catch(() => response.writeHead(500).end());
    },
  );
  issuer = "https://" + host + ":" + (await listen(server));
  t.after(() => server.close());
  return {
    issuer,
    actor(value) {
      actor = value;
    },
    token: (subject) => sign(subject, audience),
  };
}

async function services(t) {
  mkdirSync(artifacts, { recursive: true });
  const fixture = mkdtempSync(resolve(artifacts, "identity-"));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const key = resolve(fixture, "fixture-key.pem");
  const cert = resolve(fixture, "fixture-cert.pem");
  const trust = resolve(fixture, "identity.p12");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" },
  );
  const javaHome =
    process.platform === "darwin"
      ? execFileSync("/usr/libexec/java_home", ["-v", "17"], {
          encoding: "utf8",
        }).trim()
      : process.env.JAVA_HOME;
  const jvm = (name) => (javaHome ? resolve(javaHome, "bin", name) : name);
  execFileSync(
    jvm("keytool"),
    [
      "-importcert",
      "-noprompt",
      "-alias",
      "test-idp",
      "-file",
      cert,
      "-keystore",
      trust,
      "-storepass",
      "local-test",
      "-storetype",
      "PKCS12",
    ],
    { stdio: "ignore" },
  );

  const idp = await identity(t, cert, key);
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
    "spring",
    {
      SPRING_PROFILES_ACTIVE: "dev",
      SERVER_ADDRESS: host,
      PORT: String(backendPort),
      DB_URL: "jdbc:h2:mem:partner-browser;DB_CLOSE_DELAY=-1",
      DB_USER: "sa",
      DB_PASSWORD: "",
      SEED_DEMO: "false",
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
    "next",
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
  return { picked, missed, expiry, code: code.code };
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
    const { picked, missed, expiry, code } = await currentOrders(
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
    const tomorrow = dayFormat.format(Date.now() + 86_400_000);
    await page.getByLabel("Название", { exact: true }).fill("Хлеб на завтра");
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
    await page.getByLabel("Базовая цена, ₸").fill("790");
    await page.getByLabel("Обычная цена, ₸").fill("1200");
    await page.getByLabel("Минимальная цена, ₸").fill("650");
    await page.getByLabel("Приоритет уценки").selectOption("WASTE_REDUCTION");
    await page.getByLabel("Количество порций").fill("4");
    await page.getByLabel("Начало, дата", { exact: true }).fill(tomorrow);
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
      tomorrow,
    );
    await page
      .getByRole("button", { name: "Выбрать время: Начало, время" })
      .click();
    await page
      .getByRole("dialog", { name: "Начало, время" })
      .getByRole("button", { name: "11:00", exact: true })
      .click();
    await page.getByLabel("Конец, дата", { exact: true }).fill(tomorrow);
    await page.getByLabel("Конец, время", { exact: true }).fill("13:00");
    await page
      .getByLabel("Безопасно до (необязательно)")
      .fill(tomorrow + "T15:00");
    await page
      .getByLabel("Инструкция по выдаче")
      .fill("Спросите у сотрудника за стойкой");
    await page.getByRole("button", { name: "Создать черновик" }).click();
    await saved(page);
    await page
      .getByRole("row", { name: /Хлеб на завтра/ })
      .getByText(/Безопасно до/)
      .waitFor();
    await page
      .getByRole("link", { name: "Редактировать: Хлеб на завтра" })
      .click();
    assert.equal(
      await page.getByLabel("Минимальная цена, ₸").inputValue(),
      "650",
    );
    assert.equal(
      await page.getByLabel("Приоритет уценки").inputValue(),
      "WASTE_REDUCTION",
    );
    assert.ok(
      (
        await page.getByLabel("Безопасно до (необязательно)").inputValue()
      ).startsWith(tomorrow + "T15:00"),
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
    await page.getByRole("link", { name: "Цена: Хлеб и булочки" }).click();
    await page.getByLabel("Базовая цена, ₸").fill("725");
    await page.getByLabel("Приоритет уценки").selectOption("REVENUE_RECOVERY");
    await page.getByLabel("Причина изменения").fill("Цена к закрытию");
    await page.getByRole("button", { name: "Сохранить изменения" }).click();
    await saved(page);
    const changed = (await api(tenant + "/offers")).items.find(
      ({ offer }) => offer.title === "Хлеб и булочки",
    );
    assert.equal(changed.offer.quantityLeft, 6);
    assert.equal(changed.basePrice, 725);
    assert.equal(changed.pricingPriority, "REVENUE_RECOVERY");
    assert.ok(changed.offer.safeUntil);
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
      (await api(tenant + "/reservations?status=PICKED_UP")).items[0].id,
      picked.id,
    );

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
    await page.getByRole("link", { name: "Перейти в кабинет" }).waitFor();
    await page
      .getByRole("complementary", { name: "Личный кабинет" })
      .getByText("Партнёр", { exact: true })
      .waitFor();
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
    await outsider.page.getByRole("heading", { name: "Мой аккаунт" }).waitFor();
    assert.equal(
      await outsider.page
        .getByRole("link", { name: "Перейти в кабинет" })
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
    const row = adminPage.getByRole("row", { name: /Кофейня «Рассвет»/ });
    await row.waitFor();
    await noOverflow(adminPage);
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await noOverflow(adminPage);
    await adminPage.setViewportSize({ width: 1440, height: 960 });
    await row.getByRole("button", { name: "Одобрить" }).click();
    await row.getByText("Одобрено: Кофейня «Рассвет»").waitFor();
    await adminCtx.close();
  },
);
