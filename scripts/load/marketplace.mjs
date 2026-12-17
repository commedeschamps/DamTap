import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";

const base = new URL(process.env.LOAD_ORIGIN ?? "http://127.0.0.1:8080");
assert(
  ["http:", "https:"].includes(base.protocol) &&
    ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname) &&
    base.origin + "/" === base.href,
  "LOAD_ORIGIN must be a loopback origin for the disposable fixture",
);
const bearer = process.env.LOAD_BEARER;
assert(bearer, "Provide a disposable OIDC access token in LOAD_BEARER");
const seconds = Number(process.env.LOAD_SECONDS ?? 600);
assert(Number.isInteger(seconds) && seconds >= 1 && seconds <= 600);
const sample = await fetch(new URL("/api/offers/hardening-load-00001", base), {
  redirect: "error",
  signal: AbortSignal.timeout(5000),
});
assert.equal(sample.status, 200, "Load fixture is missing");
assert.equal((await sample.json()).title, "Load sample 1");

const catalogue = [
  "/api/v2/offers?page=0&size=20&sort=price",
  "/api/v2/offers?page=1&size=20&sort=ending&category=bakery",
  "/api/v2/offers?view=home",
  "/api/v2/offers?page=0&maxPrice=700&sort=discount",
];
const rates = { catalogue: 10, booking: 2 };
const experiment = randomUUID();
const requests = {};
let failed = false;

function summarize(samples) {
  const times = samples.map(({ ms }) => ms).sort((a, b) => a - b);
  const percentile = (p) => Math.round(times[Math.ceil(times.length * p) - 1]);
  return {
    count: samples.length,
    p95ms: percentile(0.95),
    p99ms: percentile(0.99),
    outcomes: Object.fromEntries(
      [...new Set(samples.map(({ outcome }) => outcome))].map((outcome) => [
        outcome,
        samples.filter((result) => result.outcome === outcome).length,
      ]),
    ),
  };
}

async function run(kind, sequence, elapsed) {
  const read = kind === "catalogue";
  const bookingPath = "/api/reservations";
  const path = read ? catalogue[sequence % catalogue.length] : bookingPath;
  const id = String((sequence % 1000) + 1).padStart(5, "0");
  const key = experiment + "-" + sequence;
  const init = read
    ? {}
    : {
        method: "POST",
        headers: {
          Authorization: "Bearer " + bearer,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          offerId: "hardening-load-" + id,
          quantity: 1,
          expectedUnitPrice: 800,
        }),
      };
  let outcome;
  try {
    const response = await fetch(new URL(path, base), {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const data = await response.json();
    outcome = response.ok
      ? String(response.status)
      : (data.code ?? String(response.status));
    if (response.status !== (read ? 200 : 201)) failed = true;
  } catch {
    outcome = "transport_error";
    failed = true;
  }
  requests[kind].push({ ms: performance.now() - elapsed, outcome });
}

async function runStream(kind, rate) {
  requests[kind] = [];
  const start = performance.now();
  const active = new Set();
  for (let sequence = 0; sequence < rate * seconds; sequence++) {
    const elapsed = start + (sequence * 1000) / rate;
    const delay = elapsed - performance.now();
    if (delay > 0) await wait(delay);
    if (active.size >= 32) {
      requests[kind].push({
        ms: performance.now() - elapsed,
        outcome: "client_saturated",
      });
      failed = true;
      continue;
    }
    const task = run(kind, sequence, elapsed);
    active.add(task);
    void task.then(() => active.delete(task));
  }
  await Promise.all(active);
}

await Promise.all(
  Object.entries(rates).map(([kind, rate]) => runStream(kind, rate)),
);
console.log(
  JSON.stringify(
    {
      seconds,
      rates,
      results: Object.fromEntries(
        Object.entries(requests).map(([kind, samples]) => [
          kind,
          summarize(samples),
        ]),
      ),
    },
    null,
    2,
  ),
);
if (failed) process.exitCode = 1;
