export type AuthConfig = ReturnType<typeof readConfig>;

export function readConfig() {
  const origin = new URL(required("AUTH_ORIGIN"));
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (
    (origin.protocol !== "https:" && !(local && origin.protocol === "http:")) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    throw new Error("Invalid AUTH_ORIGIN");
  }

  const issuer = new URL(required("CUSTOMER_JWT_ISSUER"));
  if (
    issuer.protocol !== "https:" ||
    issuer.username ||
    issuer.password ||
    issuer.search ||
    issuer.hash
  ) {
    throw new Error("Invalid CUSTOMER_JWT_ISSUER");
  }

  const audienceParameter = process.env.AUTH_OIDC_AUDIENCE_PARAMETER;
  if (
    audienceParameter &&
    !["audience", "resource"].includes(audienceParameter)
  ) {
    throw new Error("Invalid AUTH_OIDC_AUDIENCE_PARAMETER");
  }

  return {
    origin: origin.origin,
    secure: origin.protocol === "https:",
    issuer,
    audience: required("CUSTOMER_JWT_AUDIENCE"),
    audienceParameter,
    clientId: required("AUTH_OIDC_CLIENT_ID"),
    clientSecret: required("AUTH_OIDC_CLIENT_SECRET"),
    callback: new URL("/api/auth/callback", origin).href,
    upstreamTimeoutMs: readUpstreamTimeoutMs(),
    sessionSecret: readSessionSecret(),
  };
}

function readSessionSecret() {
  const raw = process.env.AUTH_SESSION_SECRET?.trim();
  if (!raw) return undefined;
  if (raw.length < 32) {
    throw new Error("Invalid AUTH_SESSION_SECRET");
  }
  return raw;
}

function readUpstreamTimeoutMs() {
  const raw = process.env.AUTH_UPSTREAM_TIMEOUT_MS?.trim();
  if (!raw) return 5000;
  if (!/^\d+$/.test(raw)) {
    throw new Error("Invalid AUTH_UPSTREAM_TIMEOUT_MS");
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1000 || value > 30000) {
    throw new Error("Invalid AUTH_UPSTREAM_TIMEOUT_MS");
  }
  return value;
}

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error("Missing " + name);
  return value;
}
