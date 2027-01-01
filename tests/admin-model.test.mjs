import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTs } from "./load-ts.mjs";

const { adminHref, operationPath, readSearch, requiresReason } = await loadTs(
  "features/admin/model",
);
const id = "129c6ced-813b-45c8-afcb-8b9b91f498a9";

test("directory links retain booking filters and detail identity", () => {
  const scope = readSearch({
    section: "reservations",
    restaurantId: id,
    customerId: "buyer@test.invalid",
    page: "4",
  });
  const url = new URL(adminHref({ ...scope, id }), "https://example.invalid");
  assert.equal(url.pathname, "/admin");
  assert.equal(url.searchParams.get("section"), "reservations");
  assert.equal(url.searchParams.get("restaurantId"), id);
  assert.equal(url.searchParams.get("customerId"), "buyer@test.invalid");
  assert.equal(url.searchParams.get("page"), "4");
  assert.equal(url.searchParams.get("id"), id);
  assert.equal(
    readSearch({ section: "constructor", id: "invalid" }).section,
    "overview",
  );
});

test("administrative actions are limited to explicit commands", () => {
  assert.equal(
    operationPath("applications", id, "reject"),
    "partner-applications/" + id + "/reject",
  );
  assert.equal(
    operationPath("reservations", id, "COMMENT"),
    "reservations/" + id + "/COMMENT",
  );
  assert.throws(() => operationPath("users", id, "grant-admin"));
  assert.throws(() => operationPath("users", "../" + id, "suspend"));
  assert.throws(() => operationPath("audit", id, "delete"));
  assert.equal(requiresReason("restore"), false);
  assert.equal(requiresReason("suspend"), true);
});
