import { test } from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";

const { validate, isMode, review } = await loadTs("features/auth/model");
const { session, payload, failure } = await loadTs("features/auth/api");
const { ApiError } = await loadTs("shared/api/client");
test("only explicit routes and fields, without invented password rules", () => {
  assert.equal(isMode("constructor"), false);
  assert.equal(isMode("register"), true);
  const data = new FormData();
  data.set("firstName", " ");
  data.set("email", "invalid");
  assert.deepEqual(Object.keys(validate("register", data)), [
    "firstName",
    "email",
    "password",
  ]);
  data.set("email", "test@example.com");
  data.set("password", "Ж 2");
  assert.deepEqual(validate("login", data), {});
  assert.deepEqual(Object.keys(validate("reset-password", data)), ["code"]);
});

test("registration only sends customer fields and requires explicit acknowledgement", async (t) => {
  const data = new FormData();
  data.set("role", "ADMIN");
  data.set("email", " test@example.com ");
  data.set("firstName", " Айша ");
  data.set("password", " spaces ");
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return Response.json({});
  });
  await assert.rejects(payload("register", data), ApiError);
  const [{ url, options }] = calls;
  assert.equal(url, "/api/auth/register");
  assert.deepEqual(JSON.parse(options.body), {
    email: "test@example.com",
    firstName: "Айша",
    password: " spaces ",
  });
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "same-origin");
  await assert.rejects(session(), ApiError);
  assert.match(failure(new ApiError("http", 401), "login"), /Неверная/);
  assert.match(failure(new ApiError("network")), /связаться/);
});

test("reservation intent cannot approve changed, missing, sold out or expired stock", () => {
  const intent = { offerId: "1", price: 1000, quantity: 2 };
  const fresh = {
    id: "1",
    price: 1000,
    quantityLeft: 2,
    endsAt: "2030-01-01T00:00:00Z",
  };
  assert.match(review(intent, { ...fresh, id: "2" }, 0), /Не удалось/);
  assert.match(review(intent, { ...fresh, price: 900 }, 0), /изменилась/);
  assert.match(review(intent, { ...fresh, quantityLeft: 0 }, 0), /разобрали/);
  assert.match(
    review(intent, { ...fresh, quantityLeft: 1 }, 0),
    /Недостаточно/,
  );
  assert.match(review(intent, fresh, Date.parse(fresh.endsAt)), /истёк/);
});
