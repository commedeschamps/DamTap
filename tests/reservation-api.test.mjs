import { test } from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";

const {
  createReservation,
  changedUnitPrice,
  reservationHistory,
  cancelReservation,
} = await loadTs("features/auth/reservation-api");
const {
  reservationAttempt,
  rememberReservation,
  pendingReservation,
  clearReservation,
} = await loadTs("features/auth/reservation-attempt");
const { ApiError } = await loadTs("shared/api/client");
const input = { offerId: "test-offer", quantity: 2, expectedUnitPrice: 750 };
const receipt = {
  id: "ad281660-c968-4eed-af0b-a65076bc5a11",
  offerId: input.offerId,
  title: "Порции",
  venue: "Пекарня",
  address: "Достык",
  quantity: 2,
  unitPrice: 750,
  totalPrice: 1500,
  quantityLeft: 0,
  createdAt: "2030-01-01T10:00:00Z",
  pickupStartsAt: "2030-01-01T11:00:00Z",
  endsAt: "2030-01-01T12:00:00Z",
  status: "ACTIVE",
};

test("a transport retry reuses the complete request and validates the confirmed price", async (t) => {
  const attempt = reservationAttempt(input, null);
  const wire = [];
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    wire.push({
      url,
      key: options.headers.get("Idempotency-Key"),
      marker: options.headers.get("X-DamTap-Request"),
      body: options.body,
    });
    if (wire.length === 1) throw new Error("network response was lost");
    return Response.json(receipt, { status: 201 });
  });
  assert.deepEqual(await createReservation(attempt), receipt);
  assert.equal(wire.length, 2);
  assert.deepEqual(wire[0], wire[1]);
  assert.deepEqual(wire[0], {
    url: "/api/auth/reservations",
    key: attempt.key,
    marker: "auth",
    body: JSON.stringify(input),
  });

  mock.mock.mockImplementation(async () =>
    Response.json(
      { ...receipt, unitPrice: 749, totalPrice: 1498 },
      { status: 201 },
    ),
  );
  await assert.rejects(createReservation(attempt), { kind: "schema" });
});

test("price changes and expired sessions require a user decision before a second request", async (t) => {
  const first = reservationAttempt(input, null);
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { code: "PRICE_CHANGED", currentUnitPrice: 820 },
      { status: 409 },
    ),
  );
  await assert.rejects(
    createReservation(first),
    (error) => error instanceof ApiError && changedUnitPrice(error) === 820,
  );
  assert.equal(fetch.mock.callCount(), 1);
  const confirmed = reservationAttempt(
    { ...input, expectedUnitPrice: 820 },
    first,
  );
  assert.notEqual(confirmed.key, first.key);
  assert.notEqual(
    reservationAttempt({ ...input, quantity: 1 }, first).key,
    first.key,
  );
  assert.equal(reservationAttempt({ ...input }, first).key, first.key);

  fetch.mock.mockImplementation(async () => Response.json({}, { status: 401 }));
  await assert.rejects(createReservation(confirmed), { status: 401 });
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(
    changedUnitPrice(
      new ApiError("http", 409, {
        code: "PRICE_CHANGED",
        currentUnitPrice: 1.7,
      }),
    ),
    null,
  );
});

test("unresolved attempts are isolated by customer, and a later attempt is not erased", (t) => {
  const data = new Map();
  const previousStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: (key) => data.delete(key),
    },
  });
  t.after(() => {
    if (previousStorage)
      Object.defineProperty(globalThis, "sessionStorage", previousStorage);
    else delete globalThis.sessionStorage;
  });
  const first = reservationAttempt(input, null);
  rememberReservation("alice", first);
  assert.deepEqual(pendingReservation("alice", input.offerId), first);
  assert.equal(pendingReservation("bob", input.offerId), null);
  const second = reservationAttempt({ ...input, quantity: 1 }, first);
  rememberReservation("alice", second);
  clearReservation("alice", first);
  assert.deepEqual(pendingReservation("alice", input.offerId), second);
  clearReservation("alice", second);
  assert.equal(pendingReservation("alice", input.offerId), null);
});

test("history consumes the requested page and cancellation stays a single guarded write", async (t) => {
  const calls = [];
  const fetch = t.mock.method(globalThis, "fetch", async (path, options) => {
    calls.push({ path, method: options.method });
    return options.method === "GET"
      ? Response.json({
          page: 1,
          size: 20,
          totalElements: 21,
          items: [receipt],
        })
      : Response.json({ ...receipt, status: "CANCELLED" });
  });
  assert.deepEqual(await reservationHistory(1, new AbortController().signal), {
    items: [receipt],
    totalElements: 21,
  });
  assert.equal((await cancelReservation(receipt.id)).status, "CANCELLED");
  assert.deepEqual(calls, [
    { path: "/api/auth/v2/reservations?page=1&size=20", method: "GET" },
    {
      path: "/api/auth/reservations/" + receipt.id + "/cancel",
      method: "POST",
    },
  ]);
  await assert.rejects(reservationHistory(0, new AbortController().signal), {
    kind: "schema",
  });
  fetch.mock.mockImplementation(async () => {
    throw new Error("network failure");
  });
  await assert.rejects(cancelReservation(receipt.id), { kind: "network" });
  assert.equal(fetch.mock.callCount(), 4);
});
