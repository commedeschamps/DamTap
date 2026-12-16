import { test } from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";

const { postApi, readReservation } = await loadTs("lib/api");
const { ApiError } = await loadTs("shared/api/client");
const receipt = {
  id: "reservation-id",
  offerId: "offer-id",
  title: "Блюдо",
  venue: "Кафе",
  address: "Адрес",
  quantity: 2,
  unitPrice: 750,
  totalPrice: 1500,
  quantityLeft: 1,
  pickupStartsAt: "2026-12-07T10:00:00Z",
  endsAt: "2026-12-07T12:00:00Z",
  createdAt: "2026-12-07T09:00:00Z",
};

test("server receipts retain confirmed whole-KZT prices and historical timestamps", () => {
  assert.deepEqual(readReservation(receipt), receipt);
});

test("malformed or inconsistent receipts cannot be presented as a successful reservation", () => {
  for (const invalid of [
    null,
    [],
    {},
    { ...receipt, unitPrice: -1 },
    { ...receipt, unitPrice: 750.5 },
    { ...receipt, quantity: 0 },
    { ...receipt, totalPrice: 1 },
    { ...receipt, quantityLeft: -1 },
    { ...receipt, endsAt: "invalid" },
    { ...receipt, status: "UNRECOGNIZED" },
    { ...receipt, endsAt: receipt.pickupStartsAt },
    { ...receipt, offerId: null },
  ]) {
    assert.throws(() => readReservation(invalid), /некорректные данные/);
  }
});

test("API responses are decoded before success, and decoding rejects corrupted server data", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(receipt),
  );
  assert.deepEqual(
    await postApi(
      "reservations",
      { offerId: "offer-id", quantity: 2 },
      readReservation,
    ),
    receipt,
  );
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, "/api/reservations");
  assert.equal(options.method, "POST");
  assert.deepEqual(JSON.parse(options.body), {
    offerId: "offer-id",
    quantity: 2,
  });
  fetch.mock.mockImplementation(async () =>
    Response.json({ ...receipt, totalPrice: 0 }),
  );
  await assert.rejects(
    postApi("reservations", {}, readReservation),
    (error) => error instanceof ApiError && error.kind === "schema",
  );
});

test("Problem Details and transport failures remain useful errors instead of false success", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ detail: "Требуется токен" }, { status: 401 }),
  );
  await assert.rejects(
    postApi("reservations", {}, readReservation),
    (error) =>
      error instanceof ApiError &&
      error.status === 401 &&
      error.problem.detail === "Требуется токен" &&
      !error.message.includes("Требуется токен"),
  );
  fetch.mock.mockImplementation(async () => {
    throw new TypeError("network unavailable");
  });
  await assert.rejects(
    postApi("reservations", {}, readReservation),
    /Не удалось связаться/,
  );
});
