import { test } from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";
const { isActive, reservationLabel, pickupWindow } = await loadTs(
  "features/account/model",
);
const now = Date.parse("2030-01-01T12:00:00Z");
const item = {
  status: "ACTIVE",
  pickupStartsAt: "2030-01-01T11:00:00Z",
  endsAt: "2030-01-01T13:00:00Z",
};
test("account respects actual status and pickup deadline", () => {
  assert.equal(isActive(item, now), true);
  assert.equal(isActive(item, Date.parse(item.endsAt)), false);
  assert.equal(
    reservationLabel(item, Date.parse(item.endsAt)),
    "Срок выдачи истёк",
  );
  for (const status of [
    "CANCELLED",
    "PICKED_UP",
    "EXPIRED",
    "NO_SHOW",
    undefined,
  ]) {
    assert.equal(isActive({ ...item, status }, now), false);
    assert.notEqual(reservationLabel({ ...item, status }, now), "Подтверждено");
  }
  assert.match(pickupWindow(item), /16:00/);
  assert.match(pickupWindow(item), /18:00/);
});
