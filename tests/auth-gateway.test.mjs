import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import next from "next/server.js";
import { loadTs } from "./load-ts.mjs";

const { NextRequest } = next;
const { handleAuth } = await loadTs("features/auth/server/gateway");
const { readConfig } = await loadTs("features/auth/server/config");
const { createAuthStore } = await loadTs("features/auth/server/store");

test("OIDC callback, private Spring proxy, expiry and logout", async (t) => {
  const issuer = "https://idp.example/realm";
  const origin = "https://damtap.example";
  const backend = "http://127.0.0.1:18080";
  const audience = "damtap-api";
  const clientId = "damtap-web";
  const customer = { id: "customer-1", firstName: "Айша" };
  const vars = {
    AUTH_ORIGIN: origin,
    CUSTOMER_JWT_ISSUER: issuer,
    CUSTOMER_JWT_AUDIENCE: audience,
    AUTH_OIDC_CLIENT_ID: clientId,
    AUTH_OIDC_CLIENT_SECRET: "fixture-secret",
    AUTH_OIDC_AUDIENCE_PARAMETER: "audience",
    NEXT_PUBLIC_AUTH_ENABLED: "true",
    BACKEND_URL: backend,
  };
  for (const [name, value] of Object.entries(vars)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }

  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "fixture", alg: "RS256" };
  const signature = () => ({ alg: "RS256", kid: jwk.kid });
  let authorization;
  let accessToken;
  let tokenCount = 0;
  let rejectSpring = false;
  let discoveryUnavailable = false;
  let wrongAudience = false;
  let wrongNonce = false;
  const springCalls = [];
  t.mock.method(globalThis, "fetch", async (request, init) => {
    const url = String(request instanceof Request ? request.url : request);
    if (url === issuer + "/.well-known/openid-configuration") {
      if (discoveryUnavailable) return new Response(null, { status: 503 });
      return Response.json({
        issuer,
        authorization_endpoint: issuer + "/authorize",
        token_endpoint: issuer + "/token",
        jwks_uri: issuer + "/keys",
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        token_endpoint_auth_methods_supported: ["client_secret_basic"],
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url === issuer + "/keys") return Response.json({ keys: [jwk] });

    if (url === issuer + "/token") {
      tokenCount++;
      const form = new URLSearchParams(init.body);
      const params = authorization.searchParams;
      assert.equal(form.get("redirect_uri"), origin + "/api/auth/callback");
      assert.equal(form.get("grant_type"), "authorization_code");
      assert.equal(form.get("code"), "provider-code");
      const basic = new Headers(init.headers).get("Authorization");
      assert.ok(basic?.startsWith("Basic "));
      const credentials = Buffer.from(basic.slice(6), "base64").toString(
        "utf8",
      );
      assert.equal(
        decodeURIComponent(credentials),
        clientId + ":fixture-secret",
      );
      assert.equal(
        createHash("sha256")
          .update(form.get("code_verifier"))
          .digest("base64url"),
        params.get("code_challenge"),
      );
      const idToken = await new SignJWT({
        nonce: wrongNonce ? "another-nonce" : params.get("nonce"),
        given_name: customer.firstName,
      })
        .setProtectedHeader(signature())
        .setSubject(customer.id)
        .setIssuer(issuer)
        .setAudience(clientId)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      accessToken = await new SignJWT({})
        .setProtectedHeader(signature())
        .setSubject(customer.id)
        .setIssuer(issuer)
        .setAudience(wrongAudience ? "other-api" : audience)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      return Response.json({
        id_token: idToken,
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 30,
      });
    }

    assert.ok(
      url.startsWith(backend + "/api/reservations") ||
        url.startsWith(backend + "/api/v2/reservations?") ||
        url.startsWith(backend + "/api/customer/"),
    );
    const headers = new Headers(init.headers);
    assert.equal(headers.get("Authorization"), "Bearer " + accessToken);
    assert.equal(headers.get("Cookie"), null);
    assert.equal(init.redirect, "error");
    springCalls.push({ url, method: init.method });
    if (url === backend + "/api/reservations" && init.method === "POST") {
      assert.equal(headers.get("Idempotency-Key"), "initial-key");
      assert.deepEqual(JSON.parse(init.body), {
        offerId: "offer-1",
        quantity: 2,
        expectedUnitPrice: 750,
      });
      return Response.json(
        { id: "fixture-reservation" },
        {
          status: 201,
          headers: { Location: "/api/reservations/fixture-reservation" },
        },
      );
    }
    if (url.startsWith(backend + "/api/v2/reservations?")) {
      return Response.json({ items: [], page: 2, size: 10, totalElements: 0 });
    }
    return new Response("[]", {
      status: rejectSpring ? 401 : 200,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": "upstream=secret",
      },
    });
  });

  function call(path, { body, cookie, originHeader = origin, extra } = {}) {
    const headers = new Headers(extra);
    if (cookie) headers.set("Cookie", cookie);
    if (body) {
      headers.set("Origin", originHeader);
      headers.set("X-DamTap-Request", "auth");
      headers.set("Content-Type", "application/json");
    }
    const request = new NextRequest(origin + "/api/auth/" + path, {
      body: body && JSON.stringify(body),
      method: body ? "POST" : "GET",
      headers,
    });
    return handleAuth(request, path.split("?")[0]);
  }

  async function start(mode = "login") {
    const response = await call(mode, {
      body: { returnTo: "/account/reservations" },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    const { authorizationUrl } = await response.json();
    authorization = new URL(authorizationUrl);
    assert.equal(authorization.origin, new URL(issuer).origin);
    assert.equal(
      authorization.searchParams.get("code_challenge_method"),
      "S256",
    );
    assert.equal(authorization.searchParams.get("audience"), audience);
    assert.equal(
      authorization.searchParams.get("prompt"),
      mode === "login" ? "login" : "create",
    );
    const flow = response.cookies.get("__Host-damtap-flow");
    assert.ok(flow.httpOnly && flow.secure && flow.sameSite === "lax");
    return flow.name + "=" + flow.value;
  }

  function finish(flow) {
    const state = authorization.searchParams.get("state");
    return call("callback?code=provider-code&state=" + state, { cookie: flow });
  }

  assert.deepEqual(await (await call("session")).json(), { customer: null });
  assert.equal((await call("reservations")).status, 401);
  assert.equal((await call("reservations", { body: {} })).status, 400);
  const body = { offerId: "offer-1", quantity: 2, expectedUnitPrice: 750 };
  const extra = { "Idempotency-Key": "initial-key" };
  assert.equal((await call("reservations", { body, extra })).status, 401);
  assert.equal((await call("v2/reservations?page=2&size=10")).status, 401);
  assert.equal(
    (
      await call("login", {
        body: { returnTo: "/account" },
        originHeader: "https://other.example",
      })
    ).status,
    403,
  );
  assert.equal(
    (await call("login", { body: { returnTo: "//other.example" } })).status,
    400,
  );
  assert.equal(
    (await call("login", { body: { returnTo: "/account", role: "ADMIN" } }))
      .status,
    400,
  );

  delete process.env.AUTH_OIDC_CLIENT_SECRET;
  const missingConfiguration = await call("session");
  assert.equal(missingConfiguration.status, 503);
  assert.equal((await missingConfiguration.json()).code, "AUTH_CONFIGURATION");
  process.env.AUTH_OIDC_CLIENT_SECRET = vars.AUTH_OIDC_CLIENT_SECRET;

  discoveryUnavailable = true;
  const providerFailure = await call("login", {
    body: { returnTo: "/account" },
  });
  assert.equal(providerFailure.status, 502);
  assert.equal((await providerFailure.json()).code, "AUTH_PROVIDER");
  discoveryUnavailable = false;

  const flow = await start("register");
  const forged = await call("callback?code=provider-code&state=invalid", {
    cookie: flow,
  });
  assert.match(forged.headers.get("Location"), /error=expired/);
  assert.equal(tokenCount, 0);

  const success = await finish(flow);
  assert.equal(
    success.headers.get("Location"),
    origin + "/account/reservations",
  );
  assert.equal(success.headers.get("Referrer-Policy"), "no-referrer");
  const session = success.cookies.get("__Host-damtap-session");
  assert.ok(session.httpOnly && session.secure && session.sameSite === "lax");
  assert.match(session.value, /^[\w-]{43}$/);
  assert.equal(success.cookies.get("__Host-damtap-flow").maxAge, 0);
  const cookie = session.name + "=" + session.value;
  assert.equal(tokenCount, 1);
  assert.match((await finish(flow)).headers.get("Location"), /error=expired/);
  assert.equal(tokenCount, 1);

  const profile = await (await call("session", { cookie })).json();
  assert.deepEqual(profile.customer, customer);
  assert.ok(profile.expiresIn > 0 && profile.expiresIn <= 30);
  const privateResponse = await call("reservations", {
    cookie,
    extra: { Authorization: "Bearer browser-header" },
  });
  assert.equal(privateResponse.status, 200);
  assert.equal(privateResponse.headers.get("Set-Cookie"), null);
  assert.deepEqual(springCalls, [
    { url: backend + "/api/reservations", method: "GET" },
  ]);
  const customerHeaders = { "X-DamTap-Customer": customer.id };
  assert.equal(
    (await call("customer/profile", { extra: customerHeaders })).status,
    401,
  );
  assert.equal((await call("customer/profile", { cookie })).status, 409);
  assert.equal(
    (
      await call("customer/favorites", {
        cookie,
        body: { id: "offer-1", selected: false },
        extra: { "X-DamTap-Customer": "previous-customer" },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call("customer/favorites/import", {
        cookie,
        body: { ids: ["offer-1"] },
        extra: customerHeaders,
        originHeader: "null",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call("customer/notifications?before=5&before=6", {
        cookie,
        extra: customerHeaders,
      })
    ).status,
    404,
  );
  assert.equal(springCalls.length, 1);
  const customerResponse = await call(
    "customer/notifications?before=10&size=1",
    {
      cookie,
      extra: customerHeaders,
    },
  );
  assert.equal(customerResponse.status, 200);
  assert.equal(customerResponse.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(springCalls.pop(), {
    url: backend + "/api/customer/notifications?before=10&size=1",
    method: "GET",
  });
  const cancel = "reservations/248bb27e-e25c-4a7d-8e35-0d986d71e770/cancel";
  assert.equal(
    (await call(cancel, { body: {}, cookie, originHeader: "null" })).status,
    403,
  );
  assert.equal((await call(cancel, { body: {}, cookie })).status, 200);
  assert.equal(springCalls[1].method, "POST");
  assert.equal((await call("reservations", { body, cookie })).status, 400);
  assert.equal(
    (await call("reservations", { body, cookie, extra, originHeader: "null" }))
      .status,
    403,
  );
  assert.equal(
    (
      await call("reservations", {
        body: { ...body, expectedUnitPrice: 1.5 },
        cookie,
        extra,
      })
    ).status,
    400,
  );
  const created = await call("reservations", { body, cookie, extra });
  assert.equal(created.status, 201);
  assert.equal(
    created.headers.get("Location"),
    "/api/reservations/fixture-reservation",
  );
  assert.equal(created.headers.get("Cache-Control"), "no-store");
  assert.equal(
    (await call("v2/reservations?page=0&page=1", { cookie })).status,
    400,
  );
  assert.equal(
    (await call("v2/reservations?size=101", { cookie })).status,
    400,
  );
  const history = await call("v2/reservations?page=2&size=10", { cookie });
  assert.equal(history.status, 200);
  assert.deepEqual(await history.json(), {
    items: [],
    page: 2,
    size: 10,
    totalElements: 0,
  });
  assert.equal(
    springCalls.at(-1).url,
    backend + "/api/v2/reservations?page=2&size=10",
  );

  assert.equal(
    (await call("logout", { body: {}, cookie })).cookies.get(session.name)
      .maxAge,
    0,
  );
  assert.deepEqual(await (await call("session", { cookie })).json(), {
    customer: null,
  });

  wrongNonce = true;
  assert.match(
    (await finish(await start())).headers.get("Location"),
    /error=provider/,
  );
  wrongNonce = false;
  wrongAudience = true;
  assert.match(
    (await finish(await start())).headers.get("Location"),
    /error=provider/,
  );
  wrongAudience = false;

  const nextSession = (await finish(await start())).cookies.get(session.name);
  const nextCookie = nextSession.name + "=" + nextSession.value;
  const dateNow = Date.now();
  const time = t.mock.method(Date, "now", () => dateNow + 31_000);
  assert.deepEqual(
    await (await call("session", { cookie: nextCookie })).json(),
    { customer: null },
  );
  time.mock.restore();

  const lastSession = (await finish(await start())).cookies.get(session.name);
  const lastCookie = lastSession.name + "=" + lastSession.value;
  rejectSpring = true;
  assert.equal(
    (await call("reservations", { cookie: lastCookie })).status,
    401,
  );
  assert.deepEqual(
    await (await call("session", { cookie: lastCookie })).json(),
    { customer: null },
  );
});

test("OIDC ES384 provider forwards RFC 8707 resource on authorize and token exchange", async (t) => {
  const issuer = "https://logto.example/oidc";
  const origin = "https://logto-app.example";
  const backend = "http://127.0.0.1:18080";
  const audience = "https://api.damtap.kz";
  const clientId = "damtap-logto-web";
  const customer = { id: "logto-user-1", firstName: "Рахат" };
  const vars = {
    AUTH_ORIGIN: origin,
    CUSTOMER_JWT_ISSUER: issuer,
    CUSTOMER_JWT_AUDIENCE: audience,
    AUTH_OIDC_CLIENT_ID: clientId,
    AUTH_OIDC_CLIENT_SECRET: "logto-fixture-secret",
    AUTH_OIDC_AUDIENCE_PARAMETER: "resource",
    NEXT_PUBLIC_AUTH_ENABLED: "true",
    BACKEND_URL: backend,
  };
  for (const [name, value] of Object.entries(vars)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }

  const { publicKey, privateKey } = await generateKeyPair("ES384");
  const jwk = {
    ...(await exportJWK(publicKey)),
    kid: "logto-es384",
    alg: "ES384",
    use: "sig",
  };
  let authorization;
  let accessTokenAlg = "ES384";
  let wrongAudience = false;
  let tokenResources = [];
  t.mock.method(globalThis, "fetch", async (request, init) => {
    const url = String(request instanceof Request ? request.url : request);
    if (url === issuer + "/.well-known/openid-configuration") {
      return Response.json({
        issuer,
        authorization_endpoint: issuer + "/auth",
        token_endpoint: issuer + "/token",
        jwks_uri: issuer + "/jwks",
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["ES384"],
        token_endpoint_auth_methods_supported: ["client_secret_basic"],
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url === issuer + "/jwks") return Response.json({ keys: [jwk] });
    if (url === issuer + "/token") {
      const form = new URLSearchParams(init.body);
      tokenResources.push(form.get("resource"));
      const idToken = await new SignJWT({
        nonce: authorization.searchParams.get("nonce"),
        given_name: customer.firstName,
      })
        .setProtectedHeader({ alg: "ES384", kid: jwk.kid })
        .setSubject(customer.id)
        .setIssuer(issuer)
        .setAudience(clientId)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      const accessTokenBuilder = new SignJWT({})
        .setSubject(customer.id)
        .setIssuer(issuer)
        .setAudience(wrongAudience ? "https://other.invalid" : audience)
        .setIssuedAt()
        .setExpirationTime("3m");
      const accessToken =
        accessTokenAlg === "HS256"
          ? await accessTokenBuilder
              .setProtectedHeader({ alg: "HS256" })
              .sign(
                new TextEncoder().encode("hs256-secret-not-accepted-012345"),
              )
          : await accessTokenBuilder
              .setProtectedHeader({ alg: "ES384", kid: jwk.kid })
              .sign(privateKey);
      return Response.json({
        id_token: idToken,
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 60,
      });
    }
    throw new Error("Unexpected fetch URL: " + url);
  });

  function call(path, { body, cookie } = {}) {
    const headers = new Headers();
    if (cookie) headers.set("Cookie", cookie);
    if (body) {
      headers.set("Origin", origin);
      headers.set("X-DamTap-Request", "auth");
      headers.set("Content-Type", "application/json");
    }
    const request = new NextRequest(origin + "/api/auth/" + path, {
      body: body && JSON.stringify(body),
      method: body ? "POST" : "GET",
      headers,
    });
    return handleAuth(request, path.split("?")[0]);
  }

  async function runFlow(mode = "login") {
    const startResponse = await call(mode, {
      body: { returnTo: "/account" },
    });
    assert.equal(startResponse.status, 200);
    const { authorizationUrl } = await startResponse.json();
    authorization = new URL(authorizationUrl);
    assert.equal(authorization.searchParams.get("resource"), audience);
    assert.equal(authorization.searchParams.get("prompt"), "login");
    assert.equal(
      authorization.searchParams.get("first_screen"),
      mode === "register" ? "register" : null,
    );
    const flow = startResponse.cookies.get("__Host-damtap-flow");
    const state = authorization.searchParams.get("state");
    return call("callback?code=logto-code&state=" + state, {
      cookie: flow.name + "=" + flow.value,
    });
  }

  const registered = await runFlow("register");
  assert.equal(registered.headers.get("Location"), origin + "/account");

  const success = await runFlow("login");
  assert.equal(success.headers.get("Location"), origin + "/account");
  assert.deepEqual(tokenResources, [audience, audience]);
  const session = success.cookies.get("__Host-damtap-session");
  const profile = await (
    await call("session", { cookie: session.name + "=" + session.value })
  ).json();
  assert.deepEqual(profile.customer, customer);

  wrongAudience = true;
  assert.match((await runFlow()).headers.get("Location"), /error=provider/);
  wrongAudience = false;

  accessTokenAlg = "HS256";
  assert.match((await runFlow()).headers.get("Location"), /error=provider/);
});

test("readConfig validates optional AUTH_UPSTREAM_TIMEOUT_MS bounds", (t) => {
  const vars = {
    AUTH_ORIGIN: "https://damtap.example",
    CUSTOMER_JWT_ISSUER: "https://idp.example/realm",
    CUSTOMER_JWT_AUDIENCE: "damtap-api",
    AUTH_OIDC_CLIENT_ID: "damtap-web",
    AUTH_OIDC_CLIENT_SECRET: "fixture-secret",
  };
  for (const [name, value] of Object.entries(vars)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }
  const prevTimeout = process.env.AUTH_UPSTREAM_TIMEOUT_MS;
  t.after(() => {
    if (prevTimeout === undefined) delete process.env.AUTH_UPSTREAM_TIMEOUT_MS;
    else process.env.AUTH_UPSTREAM_TIMEOUT_MS = prevTimeout;
  });

  delete process.env.AUTH_UPSTREAM_TIMEOUT_MS;
  assert.equal(readConfig().upstreamTimeoutMs, 5000);

  process.env.AUTH_UPSTREAM_TIMEOUT_MS = "15000";
  assert.equal(readConfig().upstreamTimeoutMs, 15000);

  for (const bad of ["500", "60000", "abc", "5000.5"]) {
    process.env.AUTH_UPSTREAM_TIMEOUT_MS = bad;
    assert.throws(() => readConfig(), /Invalid AUTH_UPSTREAM_TIMEOUT_MS/);
  }
});

test("POST /api/auth/partner-applications validates input and forwards Bearer JWT", async (t) => {
  const issuer = "https://partner-idp.example/realm";
  const origin = "https://damtap.example";
  const backend = "http://127.0.0.1:18080";
  const audience = "damtap-api";
  const clientId = "damtap-web";
  const vars = {
    AUTH_ORIGIN: origin,
    CUSTOMER_JWT_ISSUER: issuer,
    CUSTOMER_JWT_AUDIENCE: audience,
    AUTH_OIDC_CLIENT_ID: clientId,
    AUTH_OIDC_CLIENT_SECRET: "fixture-secret",
    NEXT_PUBLIC_AUTH_ENABLED: "true",
    BACKEND_URL: backend,
  };
  for (const [name, value] of Object.entries(vars)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }

  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "app-kid", alg: "RS256" };
  let authorization;
  let accessToken;
  const forwarded = [];
  t.mock.method(globalThis, "fetch", async (request, init) => {
    const url = String(request instanceof Request ? request.url : request);
    if (url === issuer + "/.well-known/openid-configuration") {
      return Response.json({
        issuer,
        authorization_endpoint: issuer + "/authorize",
        token_endpoint: issuer + "/token",
        jwks_uri: issuer + "/keys",
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        token_endpoint_auth_methods_supported: ["client_secret_basic"],
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url === issuer + "/keys") return Response.json({ keys: [jwk] });
    if (url === issuer + "/token") {
      const params = authorization.searchParams;
      const idToken = await new SignJWT({
        nonce: params.get("nonce"),
        given_name: "Алия",
      })
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .setSubject("applicant-1")
        .setIssuer(issuer)
        .setAudience(clientId)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      accessToken = await new SignJWT({})
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .setSubject("applicant-1")
        .setIssuer(issuer)
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      return Response.json({
        id_token: idToken,
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 60,
      });
    }
    assert.equal(url, backend + "/api/partner-applications");
    const headers = new Headers(init.headers);
    assert.equal(headers.get("Authorization"), "Bearer " + accessToken);
    forwarded.push(JSON.parse(init.body));
    return Response.json(
      { id: "app-123", createdAt: "2026-12-27T12:00:00Z" },
      { status: 201 },
    );
  });

  function call(path, { body, cookie } = {}) {
    const headers = new Headers();
    if (cookie) headers.set("Cookie", cookie);
    if (body) {
      headers.set("Origin", origin);
      headers.set("X-DamTap-Request", "auth");
      headers.set("Content-Type", "application/json");
    }
    return handleAuth(
      new NextRequest(origin + "/api/auth/" + path, {
        method: body ? "POST" : "GET",
        body: body && JSON.stringify(body),
        headers,
      }),
      path.split("?")[0],
    );
  }

  const unauth = await call("partner-applications", {
    body: { venue: "Кафе", email: "cafe@example.kz" },
  });
  assert.equal(unauth.status, 401);

  const started = await call("login", { body: { returnTo: "/#business" } });
  authorization = new URL((await started.json()).authorizationUrl);
  const flowCookie = started.cookies.get("__Host-damtap-flow");
  const cb = await call(
    "callback?code=c1&state=" + authorization.searchParams.get("state"),
    { cookie: flowCookie.name + "=" + flowCookie.value },
  );
  assert.equal(cb.headers.get("Location"), origin + "/#business");
  const sessionCookie = cb.cookies.get("__Host-damtap-session");
  const cookieHeader = sessionCookie.name + "=" + sessionCookie.value;

  const bad = await call("partner-applications", {
    cookie: cookieHeader,
    body: { venue: "   ", email: "not-an-email" },
  });
  assert.equal(bad.status, 400);

  const ok = await call("partner-applications", {
    cookie: cookieHeader,
    body: { venue: "  Кофейня «Рассвет»  ", email: "  owner@example.kz  " },
  });
  assert.equal(ok.status, 201);
  assert.deepEqual(forwarded, [
    { venue: "Кофейня «Рассвет»", email: "owner@example.kz" },
  ]);
});

test("readConfig validates optional AUTH_SESSION_SECRET length", (t) => {
  const vars = {
    AUTH_ORIGIN: "https://damtap.example",
    CUSTOMER_JWT_ISSUER: "https://idp.example/realm",
    CUSTOMER_JWT_AUDIENCE: "damtap-api",
    AUTH_OIDC_CLIENT_ID: "damtap-web",
    AUTH_OIDC_CLIENT_SECRET: "fixture-secret",
  };
  for (const [name, value] of Object.entries(vars)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }
  const prevSecret = process.env.AUTH_SESSION_SECRET;
  t.after(() => {
    if (prevSecret === undefined) delete process.env.AUTH_SESSION_SECRET;
    else process.env.AUTH_SESSION_SECRET = prevSecret;
  });

  delete process.env.AUTH_SESSION_SECRET;
  assert.equal(readConfig().sessionSecret, undefined);

  process.env.AUTH_SESSION_SECRET = "too-short-secret";
  assert.throws(() => readConfig(), /Invalid AUTH_SESSION_SECRET/);

  const valid = randomBytes(24).toString("hex");
  process.env.AUTH_SESSION_SECRET = valid;
  assert.equal(readConfig().sessionSecret, valid);
});

test("encrypted session store works across separate instances and rejects tampering", async (t) => {
  const secret = randomBytes(32).toString("hex");
  const issuer = "https://sealed-idp.example/realm";
  const origin = "https://damtap.example";
  const backend = "http://127.0.0.1:18080";
  const audience = "damtap-api";
  const clientId = "damtap-web";

  // Verify cross-instance decryption, purpose isolation, expiry, and revocation.
  const storeA = createAuthStore();
  const storeB = createAuthStore();
  const sealedSession = storeA.sessions.create(
    {
      customer: { id: "u-1", firstName: "Алия" },
      accessToken: "jwt-sample",
      expiresAt: Date.now() + 60_000,
    },
    secret,
  );
  assert.ok(sealedSession.startsWith("v1."));
  assert.deepEqual(storeB.sessions.get(sealedSession, secret)?.customer, {
    id: "u-1",
    firstName: "Алия",
  });
  // Flow store must reject a session cookie (HKDF purpose + AAD mismatch).
  assert.equal(storeB.flows.get(sealedSession, secret), undefined);
  // Tampered token must fail authentication tag check.
  const tampered =
    sealedSession.slice(0, -1) + (sealedSession.endsWith("A") ? "B" : "A");
  assert.equal(storeB.sessions.get(tampered, secret), undefined);
  // Opaque/unsealed string must be rejected when secret is configured.
  assert.equal(storeB.sessions.get("opaque-id-12345", secret), undefined);
  // Expired sealed token must be rejected.
  const expired = storeA.sessions.create(
    {
      customer: { id: "u-1", firstName: "Алия" },
      accessToken: "jwt-expired",
      expiresAt: Date.now() - 1000,
    },
    secret,
  );
  assert.equal(storeB.sessions.get(expired, secret), undefined);
  // Revocation blocks replay in the same runtime instance.
  storeB.sessions.delete(sealedSession, secret);
  assert.equal(storeB.sessions.get(sealedSession, secret), undefined);

  // End-to-end gateway test with AUTH_SESSION_SECRET enabled.
  const vars = {
    AUTH_ORIGIN: origin,
    CUSTOMER_JWT_ISSUER: issuer,
    CUSTOMER_JWT_AUDIENCE: audience,
    AUTH_OIDC_CLIENT_ID: clientId,
    AUTH_OIDC_CLIENT_SECRET: "fixture-secret",
    AUTH_SESSION_SECRET: secret,
    NEXT_PUBLIC_AUTH_ENABLED: "true",
    BACKEND_URL: backend,
  };
  for (const [name, value] of Object.entries(vars)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }

  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = {
    ...(await exportJWK(publicKey)),
    kid: "sealed-kid",
    alg: "RS256",
  };
  let authorization;
  t.mock.method(globalThis, "fetch", async (request) => {
    const url = String(request instanceof Request ? request.url : request);
    if (url === issuer + "/.well-known/openid-configuration") {
      return Response.json({
        issuer,
        authorization_endpoint: issuer + "/authorize",
        token_endpoint: issuer + "/token",
        jwks_uri: issuer + "/keys",
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        token_endpoint_auth_methods_supported: ["client_secret_basic"],
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url === issuer + "/keys") return Response.json({ keys: [jwk] });
    if (url === issuer + "/token") {
      const idToken = await new SignJWT({
        nonce: authorization.searchParams.get("nonce"),
        given_name: "Динара",
      })
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .setSubject("sealed-user")
        .setIssuer(issuer)
        .setAudience(clientId)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      const accessToken = await new SignJWT({})
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .setSubject("sealed-user")
        .setIssuer(issuer)
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      return Response.json({
        id_token: idToken,
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 60,
      });
    }
    if (url === backend + "/api/reservations") {
      return Response.json([]);
    }
    throw new Error("Unexpected URL: " + url);
  });

  function call(path, { body, cookie } = {}) {
    const headers = new Headers();
    if (cookie) headers.set("Cookie", cookie);
    if (body) {
      headers.set("Origin", origin);
      headers.set("X-DamTap-Request", "auth");
      headers.set("Content-Type", "application/json");
    }
    return handleAuth(
      new NextRequest(origin + "/api/auth/" + path, {
        method: body ? "POST" : "GET",
        body: body && JSON.stringify(body),
        headers,
      }),
      path.split("?")[0],
    );
  }

  const started = await call("login", { body: { returnTo: "/admin" } });
  authorization = new URL((await started.json()).authorizationUrl);
  const flowCookie = started.cookies.get("__Host-damtap-flow");
  assert.ok(flowCookie.value.startsWith("v1."));
  const cb = await call(
    "callback?code=c-sealed&state=" + authorization.searchParams.get("state"),
    { cookie: flowCookie.name + "=" + flowCookie.value },
  );
  assert.equal(cb.headers.get("Location"), origin + "/admin");
  const sessionCookie = cb.cookies.get("__Host-damtap-session");
  assert.ok(sessionCookie.value.startsWith("v1."));
  const cookieHeader = sessionCookie.name + "=" + sessionCookie.value;

  const sessionRes = await (
    await call("session", { cookie: cookieHeader })
  ).json();
  assert.deepEqual(sessionRes.customer, {
    id: "sealed-user",
    firstName: "Динара",
  });
  assert.equal(
    (await call("reservations", { cookie: cookieHeader })).status,
    200,
  );
  await call("logout", { body: {}, cookie: cookieHeader });
  assert.deepEqual(
    await (await call("session", { cookie: cookieHeader })).json(),
    { customer: null },
  );
});

test("partner operational CSV export proxy validates query and forwards CSV headers", async (t) => {
  const issuer = "https://idp-csv-export.example/realm";
  const origin = "https://damtap.example";
  const backend = "http://127.0.0.1:18080";
  const audience = "damtap-api";
  const clientId = "damtap-web";
  const restaurantId = "11111111-2222-3333-4444-555555555555";
  const locationId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
  const secret = randomBytes(32).toString("hex");
  const vars = {
    AUTH_ORIGIN: origin,
    CUSTOMER_JWT_ISSUER: issuer,
    CUSTOMER_JWT_AUDIENCE: audience,
    AUTH_OIDC_CLIENT_ID: clientId,
    AUTH_OIDC_CLIENT_SECRET: "fixture-secret",
    AUTH_SESSION_SECRET: secret,
    NEXT_PUBLIC_AUTH_ENABLED: "true",
    BACKEND_URL: backend,
  };
  for (const [name, value] of Object.entries(vars)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }

  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "csv-kid", alg: "RS256" };
  let authorization;
  const upstreamCalls = [];
  t.mock.method(globalThis, "fetch", async (request, init) => {
    const url = String(request instanceof Request ? request.url : request);
    if (url === issuer + "/.well-known/openid-configuration") {
      return Response.json({
        issuer,
        authorization_endpoint: issuer + "/authorize",
        token_endpoint: issuer + "/token",
        jwks_uri: issuer + "/keys",
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        token_endpoint_auth_methods_supported: ["client_secret_basic"],
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url === issuer + "/keys") return Response.json({ keys: [jwk] });
    if (url === issuer + "/token") {
      const idToken = await new SignJWT({
        nonce: authorization.searchParams.get("nonce"),
        given_name: "Айдана",
      })
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .setSubject("partner-csv-user")
        .setIssuer(issuer)
        .setAudience(clientId)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      const accessToken = await new SignJWT({})
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .setSubject("partner-csv-user")
        .setIssuer(issuer)
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime("3m")
        .sign(privateKey);
      return Response.json({
        id_token: idToken,
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 60,
      });
    }
    upstreamCalls.push({
      url,
      accept: new Headers(init?.headers).get("Accept"),
      auth: new Headers(init?.headers).get("Authorization"),
    });
    return new Response(
      "from,to,time_zone\r\n2027-01-04,2027-01-05,Asia/Almaty\r\n",
      {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=UTF-8",
          "Content-Disposition":
            'attachment; filename="damtap-operations-2027-01-04-to-2027-01-05.csv"',
        },
      },
    );
  });

  function call(path, { body, cookie } = {}) {
    const headers = new Headers();
    if (cookie) headers.set("Cookie", cookie);
    if (body) {
      headers.set("Origin", origin);
      headers.set("X-DamTap-Request", "auth");
      headers.set("Content-Type", "application/json");
    }
    return handleAuth(
      new NextRequest(origin + "/api/auth/" + path, {
        method: body ? "POST" : "GET",
        body: body && JSON.stringify(body),
        headers,
      }),
      path.split("?")[0],
    );
  }

  const base =
    "partner/restaurants/" + restaurantId + "/analytics/operations/export";
  assert.equal(
    (await call(base + "?from=2027-01-04&to=2027-01-05")).status,
    401,
  );
  assert.equal(upstreamCalls.length, 0);

  const started = await call("login", { body: { returnTo: "/partner" } });
  authorization = new URL((await started.json()).authorizationUrl);
  const flowCookie = started.cookies.get("__Host-damtap-flow");
  const cb = await call(
    "callback?code=c-csv&state=" + authorization.searchParams.get("state"),
    { cookie: flowCookie.name + "=" + flowCookie.value },
  );
  const sessionCookie = cb.cookies.get("__Host-damtap-session");
  const cookieHeader = sessionCookie.name + "=" + sessionCookie.value;

  for (const badQuery of [
    "",
    "?from=2027-01-04",
    "?from=04-01-2027&to=2027-01-05",
    "?from=2027-01-04&to=2027-01-05&extra=1",
    "?from=2027-01-04&to=2027-01-05&locationId=not-a-uuid",
    "?from=2027-01-04&from=2027-01-05&to=2027-01-06",
  ]) {
    const res = await call(base + badQuery, { cookie: cookieHeader });
    assert.equal(res.status, 400, "Expected 400 for query: " + badQuery);
  }
  assert.equal(upstreamCalls.length, 0);

  const ok = await call(base + "?from=2027-01-04&to=2027-01-05", {
    cookie: cookieHeader,
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("Content-Type"), "text/csv; charset=UTF-8");
  assert.equal(
    ok.headers.get("Content-Disposition"),
    'attachment; filename="damtap-operations-2027-01-04-to-2027-01-05.csv"',
  );
  assert.equal(ok.headers.get("Cache-Control"), "no-store");
  assert.match(await ok.text(), /^from,to,time_zone\r\n/);
  assert.equal(upstreamCalls[0].accept, "text/csv, application/problem+json");
  assert.ok(upstreamCalls[0].auth?.startsWith("Bearer "));

  const withLocation = await call(
    base + "?from=2027-01-04&to=2027-01-05&locationId=" + locationId,
    { cookie: cookieHeader },
  );
  assert.equal(withLocation.status, 200);
  assert.equal(
    upstreamCalls[1].url,
    backend +
      "/api/" +
      base +
      "?from=2027-01-04&to=2027-01-05&locationId=" +
      locationId,
  );
});
