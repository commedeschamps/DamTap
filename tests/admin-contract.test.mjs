import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTs } from "./load-ts.mjs";

const { partnerApplication, applicationsPage, approvedRestaurant } =
  await loadTs("features/admin/contract");
const { returnPath } = await loadTs("features/auth/model");

const appId = "33333333-3333-4333-8333-333333333333";
const restaurantId = "44444444-4444-4444-8444-444444444444";

test("returnPath permits /admin", () => {
  assert.equal(returnPath("/admin"), "/admin");
});

test("partnerApplication and applicationsPage validate backend payloads", () => {
  const row = {
    id: appId,
    venue: "Кофейня «Рассвет»",
    email: "owner@example.kz",
    createdAt: "2026-12-27T12:00:00Z",
  };
  assert.deepEqual(partnerApplication(row), row);
  assert.deepEqual(
    applicationsPage({ items: [row], page: 0, size: 20, totalElements: 1 }),
    { items: [row], page: 0, size: 20, total: 1 },
  );
  assert.throws(() => partnerApplication({ ...row, id: "invalid" }));
  assert.throws(() => partnerApplication({ ...row, createdAt: "bad-date" }));
});

test("approvedRestaurant validates id and name", () => {
  assert.deepEqual(
    approvedRestaurant({ id: restaurantId, name: "Кофейня «Рассвет»" }),
    { id: restaurantId, name: "Кофейня «Рассвет»" },
  );
  assert.throws(() => approvedRestaurant({ id: "bad", name: "Test" }));
  assert.throws(() => approvedRestaurant({ id: restaurantId, name: 123 }));
});
