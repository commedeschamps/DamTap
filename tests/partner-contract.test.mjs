import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTs } from "./load-ts.mjs";

const { offer, priceHistoryEntry } = await loadTs("features/partner/contract");
const { pricingPriorities, pricingStrategies } = await loadTs(
  "features/partner/model",
);

const baseManagedOffer = {
  locationId: "11111111-1111-4111-8111-111111111111",
  status: "DRAFT",
  basePrice: 800,
  minimumPrice: 500,
  pricingMode: "DYNAMIC",
  offer: {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Круассан",
    category: "bakery",
    image: "/images/food/chocolate-croissant.webp",
    price: 800,
    oldPrice: 1400,
    quantityLeft: 4,
    pickupStartsAt: "2026-12-27T10:00:00Z",
    endsAt: "2026-12-27T12:00:00Z",
    pickupInstructions: "У стойки",
    allergens: ["Глютен"],
  },
};

test("pricingPriorities defines expected Russian labels", () => {
  assert.deepEqual(pricingPriorities, {
    BALANCED: "Сбалансированный",
    WASTE_REDUCTION: "Меньше списаний",
    REVENUE_RECOVERY: "Максимум выручки",
  });
});

test("offer contract parses safeUntil and pricingPriority variants", () => {
  const withDeadline = offer({
    ...baseManagedOffer,
    pricingPriority: "WASTE_REDUCTION",
    offer: {
      ...baseManagedOffer.offer,
      safeUntil: "2026-12-27T15:00:00Z",
    },
  });
  assert.equal(withDeadline.safeUntil, "2026-12-27T15:00:00Z");
  assert.equal(withDeadline.pricingPriority, "WASTE_REDUCTION");

  for (const priority of Object.keys(pricingPriorities)) {
    const parsed = offer({
      ...baseManagedOffer,
      pricingPriority: priority,
      offer: { ...baseManagedOffer.offer, safeUntil: null },
    });
    assert.equal(parsed.pricingPriority, priority);
    assert.equal(parsed.safeUntil, null);
  }
});

test("offer contract defaults omitted pricingPriority and safeUntil", () => {
  const parsed = offer(baseManagedOffer);
  assert.equal(parsed.pricingPriority, "BALANCED");
  assert.equal(parsed.safeUntil, null);
});

test("offer contract rejects invalid safeUntil and unknown pricingPriority", () => {
  assert.throws(() =>
    offer({
      ...baseManagedOffer,
      offer: { ...baseManagedOffer.offer, safeUntil: "not-a-date" },
    }),
  );
  assert.throws(() =>
    offer({
      ...baseManagedOffer,
      pricingPriority: "UNKNOWN_PROFILE",
    }),
  );
});

test("priceHistoryEntry and pricingStrategies validate backend payloads", () => {
  assert.equal(pricingStrategies.static, "Фиксированная");
  assert.equal(pricingStrategies["dynamic-markdown-v1"], "Динамическая уценка");
  const valid = {
    id: "33333333-3333-4333-8333-333333333333",
    offerId: "22222222-2222-4222-8222-222222222222",
    previousPrice: 800,
    newPrice: 725,
    previousMinimumPrice: 650,
    newMinimumPrice: 650,
    strategy: "dynamic-markdown-v1",
    reason: "Цена к закрытию",
    recordedAt: "2027-01-02T06:00:00Z",
  };
  assert.deepEqual(priceHistoryEntry(valid), valid);
  assert.throws(() => priceHistoryEntry({ ...valid, id: "invalid" }));
  assert.throws(() => priceHistoryEntry({ ...valid, newPrice: -10 }));
  assert.throws(() => priceHistoryEntry({ ...valid, recordedAt: "bad-date" }));
});
