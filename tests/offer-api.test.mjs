import { test } from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";

const { readOffer, readOfferPage, readHomePage } = await loadTs(
  "features/offers/api/decoder",
);
const { requestApi, ApiError, queryString } = await loadTs("shared/api/client");
const { catalogueQuery } = await loadTs("features/catalogue/api/query");
const { availability } = await loadTs("features/offers/model/offer");
const { formatPrice } = await loadTs("features/offers/model/price");
const offer = {
  id: "id",
  title: "Блюдо",
  venue: "Кафе",
  category: "ready",
  district: "Район",
  address: "Улица",
  image: "/images/food/chicken-quinoa-bowl.webp",
  distanceKm: 5,
  price: 750,
  oldPrice: 1500,
  quantityLeft: 2,
  pickupStartsAt: "2026-12-09T10:00:00Z",
  endsAt: "2026-12-09T12:00:00Z",
  pickupInstructions: "У кассы",
  allergens: ["Молоко"],
};
const counts = {
  all: 1,
  ready: 1,
  bakery: 0,
  fruits: 0,
  dairy: 0,
  meat: 0,
  groceries: 0,
  drinks: 0,
};
const page = {
  items: [offer],
  page: 0,
  size: 20,
  totalElements: 1,
  categoryCounts: counts,
  districts: ["Район"],
};

test("validated mapping preserves backend prices, stock, ISO times and local image provenance", () => {
  const result = readOffer(offer);
  assert.equal(result.price, 750);
  assert.equal(formatPrice(1234).replace(/\s/g, ""), "1234₸");
  assert.equal(result.quantityLeft, 2);
  assert.equal(result.imageIsGenerated, true);
  assert.equal(result.distanceKm, 5);
  assert.deepEqual(readOfferPage(page).items, [result]);
  assert.equal(
    availability(result, Date.parse("2026-12-09T11:00:00Z")),
    "available",
  );
  assert.equal(
    availability(
      { ...result, quantityLeft: 0 },
      Date.parse("2026-12-09T11:00:00Z"),
    ),
    "sold-out",
  );
  assert.equal(availability(result, Date.parse(result.endsAt)), "expired");
});

test("external schema rejects fractional money, invalid timestamps/windows, image paths and envelopes", () => {
  for (const change of [
    { price: 0.5 },
    { oldPrice: 1 },
    { category: "unknown" },
    { endsAt: "tomorrow" },
    { endsAt: "2026-12-09T09:00:00Z" },
    { image: "https://evil.test/a.jpg" },
    { image: "/images/../x.webp" },
    { allergens: [1] },
    { quantityLeft: -1 },
  ])
    assert.throws(() => readOffer({ ...offer, ...change }));
  for (const value of [
    null,
    {},
    { ...page, size: 101 },
    { ...page, totalElements: 0 },
    { ...page, categoryCounts: {} },
  ])
    assert.throws(() => readOfferPage(value));
});

test("URL serialization preserves Unicode and uses SQL predicates with zero-based pages", () => {
  assert.equal(
    new URLSearchParams(
      queryString({ q: "суп & хлеб", page: 2, soon: true, absent: undefined }),
    ).get("q"),
    "суп & хлеб",
  );
  const query = new URLSearchParams(
    catalogueQuery(
      {
        q: "",
        category: "ready",
        district: "Район",
        max: 1000000,
        sort: "price",
        soon: true,
        page: 2,
        favorites: true,
      },
      ["one", "two"],
    ),
  );
  assert.equal(query.get("maxPrice"), "1000000");
  assert.equal(query.get("ids"), "one,two");
  assert.equal(query.get("page"), "2");
  assert.equal(query.get("district"), "Район");
});

test("HTTP status, Problem Details, request ID and Retry-After survive without exposing internals", async (t) => {
  const mocked = t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { detail: "private SQL secret", code: "ERROR" },
      {
        status: 400,
        headers: { "X-Request-ID": "request", "Retry-After": "60" },
      },
    ),
  );
  for (const status of [400, 401, 403, 404, 409, 429, 500, 503]) {
    mocked.mock.mockImplementation(async () =>
      Response.json(
        { detail: "private SQL secret" },
        { status, headers: { "X-Request-ID": "request", "Retry-After": "60" } },
      ),
    );
    await assert.rejects(
      requestApi("/api/test", readOffer, { method: "POST", body: {} }),
      (error) =>
        error instanceof ApiError &&
        error.status === status &&
        error.problem.detail === "private SQL secret" &&
        error.requestId === "request" &&
        error.retryAfter === "60" &&
        !error.message.includes("secret"),
    );
  }
  assert.equal(mocked.mock.calls.length, 8, "writes never retry");
});

test("malformed JSON/schema never succeeds, transient reads retry once, writes never retry", async (t) => {
  const mocked = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("not JSON"),
  );
  await assert.rejects(
    requestApi("/api/test", readOffer),
    (error) => error.kind === "json",
  );
  mocked.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(
    requestApi("/api/test", readOffer),
    (error) => error.kind === "schema",
  );
  let calls = 0;
  mocked.mock.mockImplementation(async () => {
    if (++calls === 1) throw new TypeError("offline");
    return Response.json(page);
  });
  assert.equal((await requestApi("/api/test", readOfferPage)).totalElements, 1);
  assert.equal(calls, 2);
  mocked.mock.mockImplementation(async () => {
    throw new TypeError("offline");
  });
  const before = mocked.mock.calls.length;
  await assert.rejects(requestApi("/api/test", readOffer));
  assert.equal(mocked.mock.calls.length - before, 2);
});

test("abort and timeout remain distinct structured failures", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    (_url, options) =>
      new Promise((resolve, reject) => {
        if (options.signal.aborted) reject(options.signal.reason);
        options.signal.addEventListener(
          "abort",
          () => reject(options.signal.reason),
          { once: true },
        );
      }),
  );
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(
    requestApi("/api/test", readOffer, { signal: abort.signal }),
    (error) => error.kind === "cancelled",
  );
  // An active referenced timer keeps node alive while AbortSignal.timeout runs.
  const keepAlive = setInterval(() => {}, 100);
  try {
    await assert.rejects(
      requestApi("/api/test", readOffer, { timeoutMs: 5 }),
      (error) => error.kind === "timeout",
    );
  } finally {
    clearInterval(keepAlive);
  }
});

test("price range and immediate pickup serialize before server paging", () => {
  const state = {
    q: "",
    category: "all",
    district: "",
    min: 650,
    max: 1300,
    sort: "price",
    soon: true,
    now: true,
    favorites: false,
    page: 3,
  };
  const params = new URLSearchParams(catalogueQuery(state));
  assert.equal(params.get("minPrice"), "650");
  assert.equal(params.get("maxPrice"), "1300");
  assert.equal(params.get("availableNow"), "true");
  assert.equal(params.get("soon"), "true");
  assert.equal(params.get("page"), "3");
  const malformed = new URLSearchParams(
    catalogueQuery({ ...state, min: 9000, max: 700.5 }),
  );
  assert.equal(malformed.get("minPrice"), "700");
  assert.equal(malformed.get("maxPrice"), "700");
});

test("nearby query carries radius without coordinates and decoder validates actual distances and price bounds", () => {
  const state = {
    q: "",
    category: "all",
    district: "",
    min: 0,
    max: 1000000,
    sort: "distance",
    soon: false,
    now: false,
    favorites: false,
    page: 0,
    nearby: true,
    radius: 5,
    latitude: 51.123456,
    longitude: 71.123456,
  };
  const params = new URLSearchParams(catalogueQuery(state));
  assert.equal(params.get("nearby"), "true");
  assert.equal(params.get("radiusKm"), "5");
  assert.equal(params.has("latitude"), false);
  assert.equal(params.has("longitude"), false);
  assert.ok(!params.toString().includes("51.123456"));
  assert.equal(
    readOffer({ ...offer, userDistanceKm: 0.55 }).userDistanceKm,
    0.55,
  );
  assert.equal(
    readOffer({ ...offer, userDistanceKm: null }).userDistanceKm,
    undefined,
  );
  for (const distance of [-1, NaN, "3"])
    assert.throws(() => readOffer({ ...offer, userDistanceKm: distance }));
  assert.deepEqual(
    readOfferPage({
      ...page,
      priceBounds: { min: 750, max: 2500 },
      withoutCoordinates: 3,
    }).priceBounds,
    { min: 750, max: 2500 },
  );
  assert.throws(() =>
    readOfferPage({ ...page, priceBounds: { min: 900, max: 800 } }),
  );
});

const { featuredOffers } = await loadTs("features/offers/model/offer");
const { loadHomeCatalogue } = await loadTs("features/offers/api/home");
const now = Date.parse("2026-12-09T11:00:00Z");

test("featured deals compare exact fractions before expiry and keep the grid order intact", () => {
  const items = [
    { ...offer, id: "later" },
    {
      ...offer,
      id: "rounded",
      price: 501,
      oldPrice: 1000,
      endsAt: new Date(now + 1).toISOString(),
    },
    { ...offer, id: "best", price: 499, oldPrice: 1000 },
    {
      ...offer,
      id: "earlier",
      price: 500,
      oldPrice: 1000,
      endsAt: new Date(now + 1000).toISOString(),
    },
  ];
  assert.deepEqual(
    featuredOffers(items, now).map((item) => item.id),
    ["best", "earlier", "later", "rounded"],
  );
  assert.equal(items[0].id, "later");
  assert.equal(featuredOffers(items, now + 1000).length, 2);
});

test("empty, sold out, expired, malformed and undiscounted offers are ineligible", () => {
  const invalid = [
    { quantityLeft: 0 },
    { quantityLeft: -1 },
    { endsAt: new Date(now).toISOString() },
    { endsAt: "invalid" },
    { price: 0 },
    { price: 0.1 },
    { price: NaN },
    { oldPrice: 0 },
    { oldPrice: Infinity },
    { oldPrice: offer.price },
    { oldPrice: offer.price - 1 },
  ].map((change) => ({ ...offer, ...change }));
  assert.deepEqual(featuredOffers(invalid, now), []);
  assert.deepEqual(featuredOffers([...invalid, offer], now), [offer]);
});

test("home uses one global selection and backfills expired or sold out slides", async () => {
  const items = Array.from({ length: 102 }, (_, i) => ({
    ...offer,
    id: String(i),
    price: 1000 - i,
  }));
  const calls = [];
  const data = await loadHomeCatalogue(async (query) => {
    calls.push(query);
    return {
      ...page,
      size: 15,
      totalElements: items.length,
      categoryCounts: { ...counts, all: items.length },
      items: [...items.slice(0, 8), ...items.slice(-7).reverse()],
    };
  });
  assert.deepEqual(calls, ["view=home"]);
  assert.equal(data.categoryCounts.all, 102);
  assert.equal(data.items.length, 15);
  const ids = () => featuredOffers(data.items, now).map((item) => item.id);
  assert.deepEqual(ids(), ["101", "100", "99", "98", "97"]);
  items[101].quantityLeft = 0;
  items[100].endsAt = new Date(now).toISOString();
  assert.deepEqual(ids(), ["99", "98", "97", "96", "95"]);
  items[4].price = 1;
  assert.deepEqual(ids(), ["4", "99", "98", "97", "96"]);
});

test("home discards corrupt prices and stock without dropping valid offers or accepting unsafe content", () => {
  const items = [
    offer,
    ...[
      { price: 0 },
      { price: 2.5 },
      { oldPrice: 10 },
      { oldPrice: null },
      { quantityLeft: -1 },
    ].map((change) => ({ ...offer, ...change })),
  ];
  const mixed = { ...page, items, totalElements: items.length };
  assert.deepEqual(readHomePage(mixed).items, [readOffer(offer)]);
  assert.throws(() => readOfferPage(mixed));
  assert.throws(() =>
    readHomePage({ ...page, items: [{ ...offer, image: "../bad" }] }),
  );
});

test("only a positive pricing policy signal can explain dynamic prices", () => {
  assert.equal(readOffer(offer).dynamicPricing, undefined);
  assert.equal(
    readOffer({ ...offer, dynamicPricing: "true" }).dynamicPricing,
    undefined,
  );
  assert.equal(
    readOffer({ ...offer, dynamicPricing: true }).dynamicPricing,
    true,
  );
});

test("offer decoder validates optional safeUntil deadline against pickup end", () => {
  assert.equal(readOffer(offer).safeUntil, undefined);
  assert.equal(readOffer({ ...offer, safeUntil: null }).safeUntil, undefined);
  assert.equal(
    readOffer({ ...offer, safeUntil: "2026-12-09T15:00:00Z" }).safeUntil,
    "2026-12-09T15:00:00Z",
  );
  assert.equal(
    readOffer({ ...offer, safeUntil: offer.endsAt }).safeUntil,
    offer.endsAt,
  );
  assert.throws(() => readOffer({ ...offer, safeUntil: "not-a-timestamp" }));
  assert.throws(() =>
    readOffer({ ...offer, safeUntil: "2026-12-09T11:30:00Z" }),
  );
});
