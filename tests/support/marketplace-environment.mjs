import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import {
  audience,
  clientId,
  freePort,
  ready,
  start,
  testIdentity,
} from "./browser-services.mjs";

const host = "127.0.0.1";
const database = "damtap_refactor_test";
const user = "damtap_test";
const artifacts = resolve("output/playwright/marketplace");

export async function postgres(t) {
  const bin = process.env.DAMTAP_PG_BIN;
  const data = mkdtempSync(resolve(tmpdir(), "damtap-pg-"));
  const passwordFile = resolve(data, "password");
  const cluster = resolve(data, "data");
  const password = randomUUID();
  const port = String(await freePort());
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("PG")),
  );
  function run(name, args, pgEnv = {}) {
    return execFileSync(bin ? resolve(bin, name) : name, args, {
      encoding: "utf8",
      env: { ...env, ...pgEnv },
      timeout: 45_000,
    }).trim();
  }

  let running = false;
  t.after(() => {
    if (running) run("pg_ctl", ["-D", cluster, "-m", "fast", "-w", "stop"]);
    rmSync(data, { recursive: true, force: true });
  });

  assert.match(run("initdb", ["--version"]), /\b17\./);
  writeFileSync(passwordFile, password + "\n", { mode: 0o600 });
  run("initdb", [
    "-D",
    cluster,
    "-U",
    user,
    "--encoding=UTF8",
    "--locale-provider=icu",
    "--icu-locale=und",
    "--locale=C",
    "--auth=scram-sha-256",
    "--pwfile=" + passwordFile,
  ]);
  rmSync(passwordFile);
  run("pg_ctl", [
    "-D",
    cluster,
    "-l",
    resolve(data, "postgres.log"),
    "-o",
    "-h " + host + " -p " + port + " -c unix_socket_directories=",
    "-w",
    "start",
  ]);
  running = true;

  const pgEnv = { PGPASSWORD: password, PGCONNECT_TIMEOUT: "3" };
  const connection = ["-h", host, "-p", port, "-U", user];
  run("createdb", [...connection, database], pgEnv);
  function query(sql) {
    return run(
      "psql",
      [
        ...connection,
        "-d",
        database,
        "-X",
        "-At",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        sql,
      ],
      { ...pgEnv, PGOPTIONS: "-c default_transaction_read_only=on" },
    );
  }
  assert.equal(query("SHOW server_encoding"), "UTF8");

  return {
    query,
    url: "jdbc:postgresql://" + host + ":" + port + "/" + database,
    user,
    password,
  };
}

export async function marketplace(t) {
  const db = await postgres(t);
  const { idp, cert, trust, jvm } = await testIdentity(t, artifacts);
  const backend = "http://" + host + ":" + (await freePort());
  const web = "http://" + host + ":" + (await freePort());
  const auth = {
    CUSTOMER_JWT_ISSUER: idp.issuer,
    CUSTOMER_JWT_AUDIENCE: audience,
  };

  const boot = start(
    t,
    jvm("java"),
    [
      "-Djavax.net.ssl.trustStore=" + trust,
      "-Djavax.net.ssl.trustStorePassword=local-test",
      "-jar",
      "backend/target/damtap-backend-0.1.0.jar",
    ],
    resolve(artifacts, "spring.log"),
    {
      ...auth,
      SPRING_PROFILES_ACTIVE: "prod",
      SERVER_ADDRESS: host,
      PORT: new URL(backend).port,
      DB_URL: db.url,
      DB_USER: db.user,
      DB_PASSWORD: db.password,
      FLYWAY_DB_USER: db.user,
      FLYWAY_DB_PASSWORD: db.password,
      ADMIN_API_KEY: "",
      ADMIN_OIDC_SUBJECTS: "administrator",
      CUSTOMER_JWT_JWKS_URI: idp.issuer + "/keys",
      PRICING_STRATEGY: "static",
      PICKUP_CODE_CLEANUP_ENABLED: "false",
      SEED_DEMO: "false",
      PUBLIC_WRITE_LIMIT: "80",
    },
  );
  await ready(backend + "/actuator/health/readiness", boot);
  assert.equal(
    db.query("SELECT count(*) FROM flyway_schema_history WHERE NOT success"),
    "0",
  );
  assert.ok(
    Number(
      db.query("SELECT count(*) FROM flyway_schema_history WHERE success"),
    ) >= 12,
  );
  assert.equal(db.query("SELECT count(*) FROM offers"), "0");

  const next = start(
    t,
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      host,
      "--port",
      new URL(web).port,
    ],
    resolve(artifacts, "next.log"),
    {
      ...auth,
      BACKEND_URL: backend,
      AUTH_ORIGIN: web,
      AUTH_OIDC_AUDIENCE_PARAMETER: "",
      AUTH_OIDC_CLIENT_ID: clientId,
      AUTH_OIDC_CLIENT_SECRET: "local-test",
      NODE_EXTRA_CA_CERTS: cert,
    },
  );
  await ready(web + "/offers", next);
  return { db, idp, web, backend };
}

// Protect interpolated fixture values even if a response contains unexpected data.
export function literal(value) {
  return "'" + value.replaceAll("'", "''") + "'";
}
