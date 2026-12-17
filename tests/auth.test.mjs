import { test } from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";

const { isMode, returnPath, authPath } = await loadTs("features/auth/model");
const { session, start, failure } = await loadTs("features/auth/api");
const { ApiError } = await loadTs("shared/api/client");
test("auth pages accept only explicit modes and local return paths", () => {
  assert.equal(isMode("constructor"), false);
  assert.equal(isMode("register"), true);
  assert.equal(returnPath("//other.example/"), "/account");
  assert.equal(returnPath("/offers/example"), "/offers/example");
  assert.equal(returnPath("/account/reservations"), "/account/reservations");
});

test("registration sends only the return path and requires a secure provider URL", async (t) => {
  const calls = [];
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return Response.json({ ok: true, authorizationUrl: "http://idp.example" });
  });
  await assert.rejects(start("register", "/account"), ApiError);
  const [{ url, options }] = calls;
  assert.equal(url, "/api/auth/register");
  assert.deepEqual(JSON.parse(options.body), { returnTo: "/account" });
  assert.equal(options.headers.get("X-DamTap-Request"), "auth");
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "same-origin");
  mock.mock.mockImplementation(async () =>
    Response.json({ customer: { id: "1", firstName: "Айша" }, expiresIn: 30 }),
  );
  assert.deepEqual(await session(), {
    customer: { id: "1", firstName: "Айша" },
    expiresIn: 30,
  });
  assert.match(failure(new ApiError("network")), /связаться/);
});

test("sign-in, registration and recoverable errors keep only a safe offer return path", () => {
  assert.equal(
    authPath("login", "/offers/fixture-1"),
    "/auth/login?next=%2Foffers%2Ffixture-1",
  );
  assert.equal(authPath("register", "//foreign.example"), "/auth/register");
  assert.equal(
    authPath("login", "/account/reservations", "session"),
    "/auth/login?error=session&next=reservations",
  );
});
