import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './load-ts.mjs';
const { readOffer, readOfferPage } = await loadTs('features/offers/api/decoder');
const { requestApi, ApiError, queryString } = await loadTs('shared/api/client');
const { catalogueQuery } = await loadTs('features/catalogue/api/query');
const { availability } = await loadTs('features/offers/model/offer');
const { formatPrice } = await loadTs('features/offers/model/price');
const offer = { id: 'id', title: 'Блюдо', venue: 'Кафе', category: 'ready', district: 'Район', address: 'Улица', image: '/images/food/chicken-quinoa-bowl.webp', distanceKm: 5,
  price: 750, oldPrice: 1500, quantityLeft: 2, pickupStartsAt: '2026-12-09T10:00:00Z', endsAt: '2026-12-09T12:00:00Z', pickupInstructions: 'У кассы', allergens: ['Молоко'] };
const counts = { all: 1, ready: 1, bakery: 0, fruits: 0, dairy: 0, meat: 0, groceries: 0, drinks: 0 };
const page = { items: [offer], page: 0, size: 20, totalElements: 1, categoryCounts: counts, districts: ["Район"] };
test('validated mapping preserves backend prices, stock, ISO times and local image provenance', () => {
  const result = readOffer(offer);
  assert.equal(result.price, 750);
  assert.equal(formatPrice(1234).replace(/\s/g, ''), '1234₸');
  assert.equal(result.quantityLeft, 2);
  assert.equal(result.imageIsGenerated, true);
  assert.equal(result.distanceKm, 5);
  assert.deepEqual(readOfferPage(page).items, [result]);
  assert.equal(availability(result, Date.parse('2026-12-09T11:00:00Z')), 'available');
  assert.equal(availability({ ...result, quantityLeft: 0 }, Date.parse('2026-12-09T11:00:00Z')), 'sold-out');
  assert.equal(availability(result, Date.parse(result.endsAt)), 'expired');
});
test('external schema rejects fractional money, invalid timestamps/windows, image paths and envelopes', () => {
  for (const change of [{ price: 0.5 }, { oldPrice: 1 }, { category: 'unknown' }, { endsAt: 'tomorrow' }, { endsAt: '2026-12-09T09:00:00Z' }, { image: 'https://evil.test/a.jpg' }, { image: '/images/../x.webp' }, { allergens: [1] }, { quantityLeft: -1 }]) assert.throws(() => readOffer({ ...offer, ...change }));
  for (const value of [null, {}, { ...page, size: 101 }, { ...page, totalElements: 0 }, { ...page, categoryCounts: {} }]) assert.throws(() => readOfferPage(value));
});
test('URL serialization preserves Unicode and uses SQL predicates with zero-based pages', () => {
  assert.equal(new URLSearchParams(queryString({ q: 'суп & хлеб', page: 2, soon: true, absent: undefined })).get('q'), 'суп & хлеб');
  const query = new URLSearchParams(catalogueQuery({ q: '', category: 'ready', district: 'Район', max: 1000000, sort: 'price', soon: true, page: 2, favorites: true }, ['one', 'two']));
  assert.equal(query.get('maxPrice'), '1000000');
  assert.equal(query.get('ids'), 'one,two');
  assert.equal(query.get('page'), '2');
  assert.equal(query.get('district'), 'Район');
});
test('HTTP status, Problem Details, request ID and Retry-After survive without exposing internals', async t => {
  const mocked = t.mock.method(globalThis, 'fetch', async () => Response.json({ detail: 'private SQL secret', code: 'ERROR' }, { status: 400, headers: { 'X-Request-ID': 'request', 'Retry-After': '60' } }));
  for (const status of [400, 401, 403, 404, 409, 429, 500, 503]) {
    mocked.mock.mockImplementation(async () => Response.json({ detail: 'private SQL secret' }, { status, headers: { 'X-Request-ID': 'request', 'Retry-After': '60' } }));
    await assert.rejects(requestApi('/api/test', readOffer, { method: 'POST', body: {} }), error => error instanceof ApiError && error.status === status && error.problem.detail === 'private SQL secret' && error.requestId === 'request' && error.retryAfter === '60' && !error.message.includes('secret'));
  }
  assert.equal(mocked.mock.calls.length, 8, 'writes never retry');
});
test('malformed JSON/schema never succeeds, transient reads retry once, writes never retry', async t => {
  const mocked = t.mock.method(globalThis, 'fetch', async () => new Response('not JSON'));
  await assert.rejects(requestApi('/api/test', readOffer), error => error.kind === 'json');
  mocked.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(requestApi('/api/test', readOffer), error => error.kind === 'schema');
  let calls = 0;
  mocked.mock.mockImplementation(async () => { if (++calls === 1) throw new TypeError('offline'); return Response.json(page); });
  assert.equal((await requestApi('/api/test', readOfferPage)).totalElements, 1);
  assert.equal(calls, 2);
  mocked.mock.mockImplementation(async () => { throw new TypeError('offline'); });
  const before = mocked.mock.calls.length;
  await assert.rejects(requestApi('/api/test', readOffer));
  assert.equal(mocked.mock.calls.length - before, 2);
});
test('abort and timeout remain distinct structured failures', async t => {
  t.mock.method(globalThis, 'fetch', (_url, options) => new Promise((resolve, reject) => {
    if (options.signal.aborted) reject(options.signal.reason);
    options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
  }));
  const abort = new AbortController(); abort.abort();
  await assert.rejects(requestApi('/api/test', readOffer, { signal: abort.signal }), error => error.kind === 'cancelled');
  // An active referenced timer keeps node alive while AbortSignal.timeout runs.
  const keepAlive = setInterval(() => {}, 100);
  try { await assert.rejects(requestApi('/api/test', readOffer, { timeoutMs: 5 }), error => error.kind === 'timeout'); }
  finally { clearInterval(keepAlive); }
});

test('price range and immediate pickup serialize before server paging', () => {
  const state = { q: '', category: 'all', district: '', min: 650, max: 1300, sort: 'price', soon: true, now: true, favorites: false, page: 3 };
  const params = new URLSearchParams(catalogueQuery(state));
  assert.equal(params.get('minPrice'), '650');
  assert.equal(params.get('maxPrice'), '1300');
  assert.equal(params.get('availableNow'), 'true');
  assert.equal(params.get('soon'), 'true');
  assert.equal(params.get('page'), '3');
  const malformed = new URLSearchParams(catalogueQuery({ ...state, min: 9000, max: 700.5 }));
  assert.equal(malformed.get('minPrice'), '700');
  assert.equal(malformed.get('maxPrice'), '700');
});

test('nearby query carries radius without coordinates and decoder validates actual distances and price bounds', () => {
  const state = { q: '', category: 'all', district: '', min: 0, max: 1000000, sort: 'distance', soon: false, now: false, favorites: false, page: 0, nearby: true, radius: 5, latitude: 51.123456, longitude: 71.123456 };
  const params = new URLSearchParams(catalogueQuery(state));
  assert.equal(params.get('nearby'), 'true');
  assert.equal(params.get('radiusKm'), '5');
  assert.equal(params.has('latitude'), false);
  assert.equal(params.has('longitude'), false);
  assert.ok(!params.toString().includes('51.123456'));
  assert.equal(readOffer({ ...offer, userDistanceKm: 0.55 }).userDistanceKm, 0.55);
  assert.equal(readOffer({ ...offer, userDistanceKm: null }).userDistanceKm, undefined);
  for (const distance of [-1, NaN, '3']) assert.throws(() => readOffer({ ...offer, userDistanceKm: distance }));
  assert.deepEqual(readOfferPage({ ...page, priceBounds: { min: 750, max: 2500 }, withoutCoordinates: 3 }).priceBounds, { min: 750, max: 2500 });
  assert.throws(() => readOfferPage({ ...page, priceBounds: { min: 900, max: 800 } }));
});
