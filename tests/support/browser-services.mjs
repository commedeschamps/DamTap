import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:https";
import { createServer as tcp } from "node:net";
import {
  createWriteStream,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const root = resolve(import.meta.dirname, "../..");
const host = "127.0.0.1";
export const clientId = "partner-browser";
export const audience = "partner-spring";

async function listen(server) {
  await new Promise((done, reject) =>
    server.once("error", reject).listen(0, host, done),
  );
  return server.address().port;
}

export async function freePort() {
  const server = tcp();
  const port = await listen(server);
  await new Promise((done) => server.close(done));
  return port;
}

export function start(t, command, args, logPath, env) {
  const log = createWriteStream(logPath);
  const child = spawn(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  t.after(() => child.kill());
  return child;
}

export async function ready(url, child) {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(1000),
    }).catch(() => null);
    if (response?.ok) return;
    await delay(250);
  }
  throw Error("Service unavailable: " + url);
}

async function identity(t, cert, key) {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = {
    ...(await exportJWK(publicKey)),
    alg: "RS256",
    kid: "partner-test",
  };
  const flows = new Map();
  let actor = "owner";
  let issuer;
  function sign(subject, target, claims = {}) {
    return new SignJWT({
      email: subject + "@example.invalid",
      email_verified: true,
      ...claims,
    })
      .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
      .setIssuer(issuer)
      .setSubject(subject)
      .setAudience(target)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);
  }
  const server = createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    (request, response) => {
      void (async () => {
        const { pathname, searchParams } = new URL(request.url, issuer);
        const send = (data) => {
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify(data));
        };
        if (pathname === "/.well-known/openid-configuration") {
          return send({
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
        if (pathname === "/keys") return send({ keys: [jwk] });
        if (pathname === "/authorize") {
          const code = randomUUID();
          flows.set(code, { params: searchParams, actor });
          const callback = new URL(searchParams.get("redirect_uri"));
          callback.searchParams.set("code", code);
          callback.searchParams.set("state", searchParams.get("state"));
          response.writeHead(302, { Location: callback.href }).end();
          return;
        }
        if (pathname === "/token") {
          const chunks = [];
          for await (const chunk of request) chunks.push(chunk);
          const form = new URLSearchParams(Buffer.concat(chunks).toString());
          const code = form.get("code");
          const flow = flows.get(code);
          flows.delete(code);
          assert.ok(flow);
          assert.equal(
            createHash("sha256")
              .update(form.get("code_verifier"))
              .digest("base64url"),
            flow.params.get("code_challenge"),
          );
          return send({
            access_token: await sign(flow.actor, audience),
            id_token: await sign(flow.actor, clientId, {
              nonce: flow.params.get("nonce"),
              given_name: "Алексей",
            }),
            expires_in: 600,
            token_type: "Bearer",
          });
        }
        response.writeHead(404).end();
      })().catch(() => response.writeHead(500).end());
    },
  );
  issuer = "https://" + host + ":" + (await listen(server));
  t.after(() => server.close());
  return {
    issuer,
    actor(value) {
      actor = value;
    },
    token: (subject) => sign(subject, audience),
  };
}

export async function testIdentity(t, artifacts) {
  mkdirSync(artifacts, { recursive: true });
  const fixture = mkdtempSync(resolve(artifacts, "identity-"));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const key = resolve(fixture, "fixture-key.pem");
  const cert = resolve(fixture, "fixture-cert.pem");
  const trust = resolve(fixture, "identity.p12");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" },
  );
  const javaHome =
    process.platform === "darwin"
      ? execFileSync("/usr/libexec/java_home", ["-v", "17"], {
          encoding: "utf8",
        }).trim()
      : process.env.JAVA_HOME;
  const jvm = (name) => (javaHome ? resolve(javaHome, "bin", name) : name);
  execFileSync(
    jvm("keytool"),
    [
      "-importcert",
      "-noprompt",
      "-alias",
      "test-idp",
      "-file",
      cert,
      "-keystore",
      trust,
      "-storepass",
      "local-test",
      "-storetype",
      "PKCS12",
    ],
    { stdio: "ignore" },
  );

  return { idp: await identity(t, cert, key), jvm, cert, trust };
}
