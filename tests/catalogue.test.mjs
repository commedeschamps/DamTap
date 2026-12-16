import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import ts from "typescript";
import { fileURLToPath, pathToFileURL } from "node:url";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
// Compile the real pure modules into a temporary directory; no browser or framework mock.
const output = fs.mkdtempSync(path.join(os.tmpdir(), "damtap-test-"));
fs.symlinkSync(
  path.join(testDirectory, "..", "node_modules"),
  path.join(output, "node_modules"),
  "dir",
);
for (const name of [
  "features/catalogue/model/pagination",
  "features/catalogue/model/price-range",
  "features/offers/model/price",
  "features/catalogue/model/filters",
  "features/offers/model/offer",
  "tests/fixtures/offers",
  "data/search-aliases",
  "lib/catalogue",
  "lib/offer-search",
  "lib/favorites",
  "tests/fixtures/demo-session",
  "lib/offer-clock",
  "lib/map-loading",
  "lib/pickup-time",
  "lib/pickup-status",
  "lib/search-history",
  "lib/catalogue-scroll",
]) {
  const source = fs.readFileSync(
    path.join(testDirectory, "..", `${name}.ts`),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  fs.mkdirSync(path.dirname(path.join(output, `${name}.js`)), {
    recursive: true,
  });
  fs.writeFileSync(path.join(output, `${name}.js`), compiled);
}
const { getOffers, DEMO_SESSION_LIFETIME_MS } = await import(
  pathToFileURL(path.join(output, "tests/fixtures/offers.js")).href
);
const {
  filterOffers,
  matchesOfferQuery,
  categoryCounts,
  offersForCategories,
  catalogueReturnPath,
  catalogueEmptyState,
  PRICE_LIMIT,
} = await import(pathToFileURL(path.join(output, "lib/catalogue.js")).href);
const { canonicalCataloguePath, readCataloguePosition, catalogueRestoreY } =
  await import(
    pathToFileURL(path.join(output, "lib/catalogue-scroll.js")).href
  );
const { searchOffers } = await import(
  pathToFileURL(path.join(output, "lib/offer-search.js")).href
);
const { pickupWindow, nextAstanaMidnight } = await import(
  pathToFileURL(path.join(output, "lib/pickup-time.js")).href
);
const { pickupStatus } = await import(
  pathToFileURL(path.join(output, "lib/pickup-status.js")).href
);
const { readSearchHistory, withRecentSearch, SEARCH_HISTORY_LIMIT } =
  await import(pathToFileURL(path.join(output, "lib/search-history.js")).href);
const { archivedFavorites } = await import(
  pathToFileURL(path.join(output, "lib/favorites.js")).href
);
const { nextOfferChange } = await import(
  pathToFileURL(path.join(output, "lib/offer-clock.js")).href
);
const { observeMapLoading } = await import(
  pathToFileURL(path.join(output, "lib/map-loading.js")).href
);
const { demoSessionStart } = await import(
  pathToFileURL(path.join(output, "tests/fixtures/demo-session.js")).href
);
const { readFavoriteIds, withFavoriteMembership } = await import(
  pathToFileURL(path.join(output, "lib/favorites.js")).href
);
after(() => fs.rmSync(output, { recursive: true, force: true }));
const now = Date.parse("2026-11-06T12:00:00Z");
const offers = getOffers(now);
const base = {
  q: "",
  category: "all",
  district: "",
  max: PRICE_LIMIT,
  sort: "recommended",
  favorites: false,
  soon: false,
};

test("category counts respect other filters without locking the selected category", () => {
  const selected = {
    ...base,
    category: "ready",
    max: 1000,
    district: "Есильский район",
  };
  assert.equal(filterOffers(offers, selected, [], now).length, 0);
  const candidates = offersForCategories(offers, selected, [], now);
  assert.deepEqual(
    candidates.map((offer) => offer.id),
    ["1", "5"],
  );
  assert.equal(
    categoryCounts(candidates).find((category) => category.id === "bakery")
      .count,
    2,
  );
  const constrained = {
    ...base,
    category: "bakery",
    q: "quinoa",
    max: 1500,
    district: "Есильский район",
    favorites: true,
  };
  assert.deepEqual(
    offersForCategories(offers, constrained, ["7"], now).map(
      (offer) => offer.id,
    ),
    ["7"],
  );
  assert.equal(
    offersForCategories(offers, { ...constrained, soon: true }, ["7"], now)
      .length,
    0,
  );
});

test("scroll checkpoints are scoped to catalogue conditions and reject stale or malformed state", () => {
  const path = canonicalCataloguePath("/offers?sort=price&category=ready");
  assert.equal(
    path,
    canonicalCataloguePath("/offers?category=ready&sort=price"),
  );
  for (const value of [
    "/offers/1",
    "/other",
    "//evil.example/offers",
    "javascript:alert(1)",
  ])
    assert.equal(canonicalCataloguePath(value), null);
  const position = {
    path,
    offerId: "7",
    scrollY: 900,
    cardTop: 160,
    width: 390,
    savedAt: now,
  };
  assert.deepEqual(
    readCataloguePosition(JSON.stringify(position), now + 1000),
    position,
  );
  assert.equal(
    readCataloguePosition(JSON.stringify(position), now + 3_600_001),
    null,
  );
  for (const change of [
    { scrollY: -1 },
    { width: 0 },
    { offerId: "" },
    { savedAt: now + 1 },
    { cardTop: "bad" },
    { path: "/other" },
  ])
    assert.equal(
      readCataloguePosition(JSON.stringify({ ...position, ...change }), now),
      null,
    );
  for (const raw of ["broken", "{}", "null"])
    assert.equal(readCataloguePosition(raw, now), null);
});

test("return position follows the card when content shifts and adapts after rotation", () => {
  const position = {
    path: "/offers",
    offerId: "7",
    scrollY: 900,
    cardTop: 160,
    width: 390,
    savedAt: now,
  };
  assert.equal(catalogueRestoreY(position, 1060, 390), 900);
  assert.equal(catalogueRestoreY(position, 1180, 390), 1020);
  assert.equal(catalogueRestoreY(position, 1060, 844), 964);
  assert.equal(catalogueRestoreY(position, null, 390), 900);
  assert.equal(catalogueRestoreY(position, 50, 390), 0);
});

test("pickup status changes at the start, end and stock boundaries with Russian minute labels", () => {
  const offer = {
    ...offers[0],
    pickupStartsAt: new Date(now + 5 * 60_000).toISOString(),
    endsAt: new Date(now + 3 * 3_600_000).toISOString(),
  };
  assert.equal(pickupStatus(offer, now).label, "Выдача начнётся через 5 минут");
  assert.equal(
    pickupStatus(offer, now + 3 * 60_000).label,
    "Выдача начнётся через 2 минуты",
  );
  assert.equal(
    pickupStatus(offer, now + 4 * 60_000 + 1).label,
    "Выдача начнётся через 1 минуту",
  );
  assert.equal(pickupStatus(offer, now + 5 * 60_000).state, "ready");
  assert.equal(pickupStatus(offer, Date.parse(offer.endsAt)).state, "ended");
  assert.equal(
    pickupStatus({ ...offer, quantityLeft: 0 }, now).label,
    "Порции закончились",
  );
  assert.equal(nextOfferChange([offer], now), now + 60_000);
  assert.equal(
    nextOfferChange([offer], now + 4 * 60_000 + 1),
    now + 5 * 60_000,
  );
  assert.equal(nextOfferChange([offer], now + 5 * 60_000), now + 3_600_000);
});

test("recent searches are bounded, normalized, deduplicated and safe with damaged storage", () => {
  const first = withRecentSearch([], "  croisant   chocolate  ");
  assert.deepEqual(first, ["croisant chocolate"]);
  assert.deepEqual(withRecentSearch(["soup", ...first], "CROISANT chocolate"), [
    "CROISANT chocolate",
    "soup",
  ]);
  assert.deepEqual(withRecentSearch(first, "  "), first);
  assert.deepEqual(withRecentSearch(first, "x".repeat(121)), first);
  const many = Array.from({ length: 10 }, (_, i) => `query ${i}`).reduce(
    (items, query) => withRecentSearch(items, query),
    [],
  );
  assert.equal(many.length, SEARCH_HISTORY_LIMIT);
  assert.equal(many[0], "query 9");
  assert.deepEqual(
    readSearchHistory('["  суп ", "СУП", 3, null, "", "торт"]'),
    ["суп", "торт"],
  );
  for (const raw of ["broken", "{}", "null"])
    assert.deepEqual(readSearchHistory(raw), []);
});

test("favorite archive includes expired, empty and missing items without active or unsaved offers", () => {
  const fixtures = [...offers, { ...offers[0], id: "empty", quantityLeft: 0 }];
  const favorites = ["1", "2", "8", "empty", "deleted"];
  const archived = archivedFavorites(fixtures, favorites, now + 90 * 60_000);
  assert.deepEqual(
    archived.map((item) => item.id),
    ["8", "empty", "deleted"],
  );
  assert.equal(archived.at(-1).offer, null);
  assert.equal(archivedFavorites(fixtures, [], now).length, 0);
  assert.equal(archivedFavorites(fixtures, ["1"], now).length, 0);
});

test("fuzzy search accepts typos, word order, transliteration, English and wrong layouts", () => {
  for (const query of [
    "круасан",
    "круассан  с шоколадом",
    "шоколадом круассан",
    "kruassan",
    "croisant",
    "chocolate croissant",
    "kruassan шоколад",
    "rhefccfy",
  ]) {
    assert.equal(searchOffers(offers, query)[0]?.id, "1", query);
  }
  for (const query of [
    "chiken bowl",
    "kuricey boul",
    "green kitchen",
    "пкуут лшесрут",
  ]) {
    assert.ok(
      searchOffers(offers, query).some((offer) => offer.id === "2"),
      query,
    );
  }
  assert.ok(
    searchOffers(offers, "red velvet cake").some((offer) => offer.id === "5"),
  );
  assert.ok(
    searchOffers(offers, "seafood soup").some((offer) => offer.id === "8"),
  );
  assert.ok(searchOffers(offers, "dostyk").some((offer) => offer.id === "1"));
  assert.equal(searchOffers(offers, "zxqv123").length, 0);
  assert.equal(
    searchOffers(offers, "croissant sushi").length,
    0,
    "all words must match the same offer",
  );
  assert.equal(
    filterOffers(offers, { ...base, q: "croisant", category: "ready" }, [], now)
      .length,
    0,
  );
  assert.equal(
    filterOffers(
      offers,
      { ...base, q: "croisant", favorites: true },
      ["2"],
      now,
    ).length,
    0,
  );
});

test("favorite empty states distinguish expired items from filters and first use", () => {
  const favorites = { ...base, favorites: true };
  assert.match(
    catalogueEmptyState(offers, favorites, [], now).title,
    /Здесь будет/,
  );
  assert.match(
    catalogueEmptyState(offers, favorites, ["8"], now + 2 * 3_600_000).title,
    /недоступны/,
  );
  assert.match(
    catalogueEmptyState(offers, favorites, ["deleted"], now).title,
    /недоступны/,
  );
  assert.equal(
    catalogueEmptyState(offers, { ...favorites, max: 0 }, ["1"], now).action,
    "filters",
  );
  assert.equal(
    catalogueEmptyState(offers, favorites, ["1"], now + 24 * 3_600_000).action,
    "all",
  );
  assert.equal(
    catalogueEmptyState(offers, base, [], now + 24 * 3_600_000).action,
    null,
  );
});

test("pickup labels use Astana dates across midnight and year boundaries", () => {
  const late = Date.parse("2026-12-31T18:30:00.000Z");
  const start = "2026-12-31T18:45:00.000Z";
  const end = "2026-12-31T20:48:00.000Z";
  assert.deepEqual(pickupWindow(start, end, late), {
    start: "сегодня, 23:45",
    end: "завтра, 01:48",
  });
  assert.deepEqual(
    pickupWindow("2026-12-31T10:00:00Z", "2026-12-31T11:00:00Z", late),
    { start: "сегодня, 15:00", end: "16:00" },
  );
  const midnight = Date.parse("2026-12-31T19:00:00Z");
  assert.equal(nextAstanaMidnight(late + 123), midnight);
  assert.deepEqual(pickupWindow(start, end, midnight), {
    start: "31 декабря, 23:45",
    end: "сегодня, 01:48",
  });
  assert.equal(
    nextOfferChange([{ endsAt: end, quantityLeft: 1 }], late + 25 * 60_000),
    midnight,
    "day labels update even without an expiry",
  );
});

test("availability clock wakes at the two-hour and expiry boundaries, not every second", () => {
  const end = now + 3 * 3_600_000;
  const fixtures = [{ endsAt: new Date(end).toISOString(), quantityLeft: 1 }];
  assert.equal(nextOfferChange(fixtures, now), end - 2 * 3_600_000);
  assert.equal(nextOfferChange(fixtures, end - 2 * 3_600_000), end);
  const timed = [
    { ...fixtures[0], pickupStartsAt: new Date(now).toISOString() },
  ];
  assert.equal(
    nextOfferChange(timed, end - 120 * 60_000, true),
    end - 119 * 60_000,
    "hero countdown updates each minute even beyond one hour",
  );
  assert.equal(nextOfferChange(timed, end - 2 * 3_600_000), end - 3_600_000);
  assert.equal(nextOfferChange(timed, end - 3_600_000), end - 59 * 60_000);
  assert.equal(nextOfferChange(fixtures, end - 60_000), end);
  assert.equal(nextOfferChange(fixtures, end), null);
  assert.equal(
    nextOfferChange([{ ...fixtures[0], quantityLeft: 0 }], now),
    null,
  );
  assert.equal(nextOfferChange([], now), null);
  const before = filterOffers(offers, { ...base, soon: true }, [], now);
  const boundary = nextOfferChange(
    offers.map(({ endsAt, quantityLeft }) => ({ endsAt, quantityLeft })),
    now,
  );
  assert.ok(boundary > now);
  assert.notDeepEqual(
    filterOffers(offers, { ...base, soon: true }, [], boundary),
    before,
  );
});

test("map recovers after successful loading, retains failed tile warnings, and detaches listeners", () => {
  const events = new Map();
  let ready = false;
  let tilesLoaded = true;
  const map = {
    on(name, listener) {
      events.set(name, listener);
    },
    off(name) {
      events.delete(name);
    },
    isStyleLoaded: () => true,
    areTilesLoaded: () => tilesLoaded,
  };
  const stop = observeMapLoading(
    map,
    () => {
      ready = true;
    },
    () => {
      ready = false;
    },
  );
  events.get("load")();
  assert.equal(ready, true);
  const tile = { state: "errored" };
  events.get("error")({ tile });
  events.get("idle")();
  assert.equal(ready, false, "errored tiles can count as loaded in MapLibre");
  tile.state = "loading";
  tilesLoaded = false;
  events.get("idle")();
  assert.equal(ready, false);
  tile.state = "loaded";
  tilesLoaded = true;
  events.get("idle")();
  assert.equal(ready, true, "later idle recovers without recreating the map");
  events.get("error")({});
  assert.equal(ready, false);
  events.get("idle")();
  assert.equal(ready, true, "a transient non-tile error can also recover");
  stop();
  assert.equal(events.size, 0);
});

test("search, category, price and favorites intersect", () => {
  const result = filterOffers(
    offers,
    {
      ...base,
      q: "  КРУАССАН  ",
      category: "bakery",
      max: 1500,
      favorites: true,
    },
    ["1", "2"],
    now,
  );
  assert.deepEqual(
    result.map((offer) => offer.id),
    ["1"],
  );
  assert.equal(
    filterOffers(offers, { ...base, q: "круассан", category: "ready" }, [], now)
      .length,
    0,
  );
});

test("district and sort use the full filtered result set", () => {
  const result = filterOffers(
    offers,
    { ...base, district: "Есильский район", sort: "price" },
    [],
    now,
  );
  assert.deepEqual(
    result.map((offer) => offer.price),
    [750, 1000, 1300],
  );
});

test("soon means the next two hours and excludes expired or empty offers", () => {
  const fixtures = [
    ...offers,
    { ...offers[0], id: "expired", endsAt: new Date(now).toISOString() },
    { ...offers[1], id: "empty", quantityLeft: 0 },
  ];
  const result = filterOffers(
    fixtures,
    { ...base, soon: true, sort: "ending" },
    [],
    now,
  );
  assert.deepEqual(
    result.map((offer) => offer.id),
    ["8", "4", "6"],
  );
  assert.equal(filterOffers(offers, base, [], now + 6 * 3_600_000).length, 0);
});

test("malformed price extremes are bounded and empty categories stay empty", () => {
  assert.equal(filterOffers(offers, { ...base, max: -50 }, [], now).length, 0);
  assert.equal(
    filterOffers(offers, { ...base, max: 999999 }, [], now).length,
    offers.length,
  );
  const withoutFruitStock = offers.map((offer) =>
    offer.category === "fruits" ? { ...offer, quantityLeft: 0 } : offer,
  );
  assert.equal(
    filterOffers(withoutFruitStock, { ...base, category: "fruits" }, [], now)
      .length,
    0,
  );
});

test("search suggestions remain selectable under retained constraints", () => {
  const filters = {
    ...base,
    max: 1500,
    favorites: true,
    district: "Есильский район",
    q: "старый запрос",
  };
  const favorites = ["1", "4", "5"];
  const candidates = filterOffers(
    offers,
    { ...filters, q: "" },
    favorites,
    now,
  );
  assert.deepEqual(
    candidates.map((offer) => offer.id),
    ["1", "5"],
  );
  assert.equal(
    candidates.filter((offer) => matchesOfferQuery(offer, "ролл")).length,
    0,
  );
  assert.equal(
    candidates.filter((offer) => matchesOfferQuery(offer, "  АСТАНА  ")).length,
    2,
  );
  for (const candidate of candidates) {
    assert.ok(
      filterOffers(
        offers,
        { ...filters, q: candidate.title },
        favorites,
        now,
      ).some((offer) => offer.id === candidate.id),
    );
  }
});

test("category availability changes with inventory instead of promising empty choices", () => {
  assert.deepEqual(
    categoryCounts(offers)
      .filter((category) => category.count > 0)
      .map((category) => [category.id, category.count]),
    [
      ["ready", 8],
      ["bakery", 4],
      ["desserts", 2],
      ["soups", 3],
      ["sushi", 1],
      ["salads", 1],
      ["fruits", 2],
      ["dairy", 2],
      ["meat", 1],
      ["groceries", 1],
      ["drinks", 2],
    ],
  );
  assert.equal(
    categoryCounts([]).every((category) => category.count === 0),
    true,
  );
});

test("specific food sections preserve broad categories and intersect with catalogue filters", () => {
  for (const [category, ids] of [
    ["desserts", ["5", "19"]],
    ["soups", ["3", "8", "20"]],
    ["sushi", ["4"]],
    ["salads", ["7"]],
  ]) {
    assert.deepEqual(
      filterOffers(offers, { ...base, category }, [], now).map(
        (offer) => offer.id,
      ),
      ids,
    );
  }
  assert.deepEqual(
    filterOffers(offers, { ...base, category: "ready" }, [], now).map(
      (offer) => offer.id,
    ),
    ["2", "3", "4", "7", "8", "17", "18", "20"],
  );
  assert.deepEqual(
    filterOffers(offers, { ...base, category: "bakery" }, [], now).map(
      (offer) => offer.id,
    ),
    ["1", "5", "6", "19"],
  );
  assert.deepEqual(
    filterOffers(
      offers,
      { ...base, category: "soups", q: "soups", max: 1600 },
      [],
      now,
    ).map((offer) => offer.id),
    ["3", "20"],
  );
  assert.deepEqual(
    filterOffers(
      offers,
      {
        ...base,
        category: "soups",
        district: "Алматинский район",
        favorites: true,
      },
      ["8"],
      now,
    ).map((offer) => offer.id),
    ["8"],
  );
  assert.equal(
    filterOffers(
      offers,
      {
        ...base,
        category: "soups",
        district: "Алматинский район",
        favorites: true,
      },
      ["3"],
      now,
    ).length,
    0,
  );
  const remaining = offersForCategories(
    offers,
    { ...base, category: "soups" },
    [],
    now + 90 * 60_000,
  );
  assert.equal(
    categoryCounts(remaining).find((category) => category.id === "soups").count,
    2,
  );
  assert.equal(
    categoryCounts(remaining).find((category) => category.id === "sushi").count,
    0,
  );
});

test("demo deadlines stay stable while active and renew after the final offer expires", () => {
  const initial = demoSessionStart(undefined, now);
  const later = now + 10 * 60_000;
  assert.deepEqual(
    getOffers(demoSessionStart(String(initial), later)),
    getOffers(initial),
  );
  const expired = now + 24 * 3_600_000;
  assert.equal(
    demoSessionStart(String(initial), now + DEMO_SESSION_LIFETIME_MS - 1),
    initial,
  );
  assert.equal(
    demoSessionStart(String(initial), now + DEMO_SESSION_LIFETIME_MS),
    now + DEMO_SESSION_LIFETIME_MS,
  );
  assert.equal(demoSessionStart(String(initial), expired), expired);
  assert.equal(filterOffers(getOffers(initial), base, [], expired).length, 0);
  const refreshed = getOffers(demoSessionStart(String(initial), expired));
  assert.equal(
    filterOffers(refreshed, base, [], expired).length,
    offers.length,
  );
  assert.equal(demoSessionStart(String(expired), expired + 60_000), expired);
  for (const invalid of ["", "NaN", "Infinity", "-1", "123", String(later)])
    assert.equal(demoSessionStart(invalid, now), now);
});

test("detail return URL preserves filters but rejects foreign URLs and routes", () => {
  assert.equal(
    catalogueReturnPath("/offers?category=bakery&max=1500"),
    "/offers?category=bakery&max=1500",
  );
  for (const input of [
    "https://evil.example/offers",
    "//evil.example/offers",
    "/offers/1",
    "/other",
    "javascript:alert(1)",
    null,
  ]) {
    assert.equal(catalogueReturnPath(input), "/offers");
  }
});

test("favorite undo preserves unrelated changes and remains idempotent", () => {
  const addedFirst = withFavoriteMembership([], "1", true);
  const addedSecond = withFavoriteMembership(addedFirst, "2", true);
  assert.deepEqual(withFavoriteMembership(addedSecond, "1", false), ["2"]);
  assert.deepEqual(withFavoriteMembership(addedSecond, "1", true), ["1", "2"]);
  assert.deepEqual(readFavoriteIds('["1", "1", 12, null, "2"]'), ["1", "2"]);
  assert.deepEqual(readFavoriteIds("broken"), []);
});

test("expanded demo catalogue has complete valid offers across the new categories", () => {
  assert.equal(offers.length, 20);
  assert.equal(new Set(offers.map((offer) => offer.id)).size, offers.length);
  for (const offer of offers) {
    assert.ok(
      Number.isInteger(offer.price) &&
        offer.price > 0 &&
        offer.price <= offer.oldPrice,
    );
    assert.ok(offer.quantityLeft > 0 && Number.isInteger(offer.quantityLeft));
    assert.ok(Date.parse(offer.pickupStartsAt) < Date.parse(offer.endsAt));
    assert.ok(Date.parse(offer.endsAt) <= now + DEMO_SESSION_LIFETIME_MS);
    assert.ok(
      fs.existsSync(path.join(testDirectory, "..", "public", offer.image)),
    );
    assert.ok(
      offer.title && offer.venue && offer.address && offer.pickupInstructions,
    );
  }
  const dairy = filterOffers(
    offers,
    { ...base, category: "dairy", max: 1300 },
    [],
    now,
  );
  assert.deepEqual(
    dairy.map((offer) => offer.id),
    ["15"],
  );
  assert.deepEqual(
    filterOffers(
      offers,
      { ...base, category: "drinks", sort: "price" },
      [],
      now,
    ).map((offer) => offer.id),
    ["13", "16"],
  );
});

test("every demo offer uses a distinct generated photograph with recorded provenance", () => {
  const manifest = JSON.parse(
    fs.readFileSync(
      path.join(testDirectory, "..", "public/images/food/generation.json"),
      "utf8",
    ),
  );
  assert.equal(new Set(offers.map((offer) => offer.image)).size, offers.length);
  for (const offer of offers) {
    assert.equal(offer.imageIsGenerated, true);
    assert.notEqual(offer.imageIsIllustration, true);
    assert.ok(offer.image.startsWith("/images/food/"));
    const asset = manifest.assets.find((asset) => asset.offerId === offer.id);
    assert.ok(asset && offer.image.endsWith("/" + asset.file));
    assert.ok(asset.prompt.includes("Subject:"));
  }
  for (const [query, id] of [
    ["margherita pizza", "17"],
    ["chicken mushroom pasta", "18"],
    ["cheesecake", "19"],
    ["lentil soup", "20"],
  ]) {
    assert.ok(
      searchOffers(offers, query).some((offer) => offer.id === id),
      query,
    );
  }
});

test("empty server page under filters offers recovery without inventing inventory", () => {
  assert.equal(
    catalogueEmptyState([], { ...base, min: 999999 }, [], now).action,
    "all",
  );
  assert.equal(
    catalogueEmptyState([], { ...base, now: true }, [], now).action,
    "all",
  );
  assert.equal(catalogueEmptyState([], base, [], now).action, null);
});

const { readPriceDraft, priceDraft, priceScaleMaximum } = await import(
  pathToFileURL(path.join(output, "features/catalogue/model/price-range.js"))
    .href
);

test("price drafts retain zero, equal bounds and an open upper bound; reject invalid integer KZT", () => {
  assert.deepEqual(readPriceDraft({ lower: "", upper: "" }), {
    min: 0,
    max: PRICE_LIMIT,
    error: "",
  });
  assert.deepEqual(priceDraft({ min: 0, max: 0 }), { lower: "", upper: "0" });
  assert.deepEqual(readPriceDraft({ lower: "700", upper: "700" }), {
    min: 700,
    max: 700,
    error: "",
  });
  for (const draft of [
    { lower: "701", upper: "700" },
    { lower: "-1", upper: "" },
    { lower: "1.5", upper: "" },
    { lower: "NaN", upper: "" },
    { lower: "", upper: "1000001" },
  ])
    assert.ok(readPriceDraft(draft).error);
  assert.equal(priceScaleMaximum({ lower: "700", upper: "900" }, 3000), 3000);
  assert.equal(priceScaleMaximum({ lower: "", upper: "5000" }, 3000), 5000);
  assert.equal(priceScaleMaximum({ lower: "", upper: "" }, 5000), 5000);
});

test("KZT and discounts never imply a negative price or free paid item", async () => {
  const { formatPrice, discountPercent } = await import(
    pathToFileURL(path.join(output, "features/offers/model/price.js")).href
  );
  assert.equal(formatPrice(1250).replaceAll("\u00a0", " "), "1 250 ₸");
  assert.equal(discountPercent(750, 1500), 50);
  assert.equal(discountPercent(1, 10000), 99);
  for (const pair of [
    [-1, 50],
    [30, 0],
    [40, 30],
    [NaN, 40],
    [50, 50],
  ])
    assert.equal(discountPercent(...pair), 0);
});

test("pickup labels use Astana dates, actual remaining minutes and no seconds", async () => {
  const { pickupLabel } = await import(
    pathToFileURL(path.join(output, "lib/pickup-time.js")).href
  );
  const start = "2026-11-06T11:00Z";
  assert.equal(
    pickupLabel(start, "2026-11-06T12:35Z", now),
    "До 17:35 · осталось 35 мин",
  );
  assert.equal(
    pickupLabel(start, "2026-11-06T19:00Z", now),
    "Забрать завтра до 00:00",
  );
  assert.equal(
    pickupLabel("2026-11-06T18:30Z", "2026-11-06T19:30Z", now),
    "Забрать сегодня, 23:30 – завтра, 00:30",
  );
  assert.equal(
    pickupLabel(start, "2026-11-06T12:00Z", now),
    "Предложение завершено",
  );
  assert.equal(pickupLabel(start, "", now), "Время выдачи не указано");
});

test("pagination stays bounded and keeps endpoints and the current page reachable", async () => {
  const { pageSlots, boundedPage } = await import(
    pathToFileURL(path.join(output, "features/catalogue/model/pagination.js"))
      .href
  );
  assert.deepEqual(pageSlots(0, 1), [0]);
  assert.deepEqual(pageSlots(1, 3), [0, 1, 2]);
  assert.deepEqual(pageSlots(0, 60), [0, 1, 2, "gap", 59]);
  assert.deepEqual(pageSlots(25, 60), [0, "gap", 25, "gap", 59]);
  assert.deepEqual(pageSlots(59, 60), [0, "gap", 57, 58, 59]);
  assert.equal(boundedPage(8, 20, 12), 1);
  assert.equal(boundedPage(1, 12, 12), 0);
  assert.equal(boundedPage(1, 0, 12), 0);
  assert.equal(boundedPage(-1, 24, 12), 0);
});

test("guest import is additive and preserves local saves on partial failure", async () => {
  const { importGuestFavorites } = await import(
    pathToFileURL(path.join(output, "lib/favorites.js")).href
  );
  const ids = Object.freeze(["one", "one", "two"]);
  assert.deepEqual(
    await importGuestFavorites(ids, async (batch) => {
      assert.deepEqual(batch, ["one", "two"]);
      return ["one", "account-only"];
    }),
    ["two"],
  );
  await assert.rejects(
    importGuestFavorites(ids, async () => {
      throw new Error("offline");
    }),
  );
  assert.deepEqual(ids, ["one", "one", "two"]);
});
