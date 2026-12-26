import { createRemoteJWKSet, jwtVerify } from "jose";
import * as oidc from "openid-client";
import type { EntryMode } from "../model";
import type { AuthConfig } from "./config";
import { flowLifetime, sessionLifetime, type Flow } from "./store";

async function discover(config: AuthConfig) {
  const provider = await oidc.discovery(
    config.issuer,
    config.clientId,
    undefined,
    oidc.ClientSecretBasic(config.clientSecret),
    { timeout: 4, execute: [oidc.enableNonRepudiationChecks] },
  );

  const { jwks_uri } = provider.serverMetadata();
  const jwks = jwks_uri && new URL(jwks_uri);
  if (!jwks || jwks.protocol !== "https:" || jwks.username || jwks.password) {
    throw new Error("Invalid provider JWKS endpoint");
  }
  return {
    provider,
    keys: createRemoteJWKSet(jwks, { timeoutDuration: 4000 }),
  };
}

const discoveries = new Map<string, ReturnType<typeof discover>>();

function getProvider(config: AuthConfig) {
  const key = `${config.issuer.href}|${config.clientId}`;
  let pending = discoveries.get(key);
  if (!pending) {
    pending = discover(config).catch((error: unknown) => {
      discoveries.delete(key);
      throw error;
    });
    discoveries.set(key, pending);
  }
  return pending;
}

export async function startOidc(
  config: AuthConfig,
  mode: EntryMode,
  returnTo: string,
) {
  const { provider } = await getProvider(config);
  const verifier = oidc.randomPKCECodeVerifier();
  const flow: Flow = {
    mode,
    returnTo,
    verifier,
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
    expiresAt: Date.now() + flowLifetime * 1000,
  };
  const params = new URLSearchParams({
    redirect_uri: config.callback,
    scope: "openid profile email",
    response_mode: "query",
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    state: flow.state,
    nonce: flow.nonce,
    prompt:
      mode === "register" && config.audienceParameter !== "resource"
        ? "create"
        : "login",
  });
  if (mode === "register" && config.audienceParameter === "resource") {
    params.set("first_screen", "register");
  }
  if (config.audienceParameter) {
    params.set(config.audienceParameter, config.audience);
  }
  return {
    flow,
    authorizationUrl: oidc.buildAuthorizationUrl(provider, params),
  };
}

export async function completeOidc(
  config: AuthConfig,
  flow: Flow,
  callbackQuery: string,
) {
  const { provider, keys } = await getProvider(config);
  const callback = new URL(config.callback);
  callback.search = callbackQuery;
  const tokenParams =
    config.audienceParameter === "resource"
      ? { resource: config.audience }
      : undefined;
  const tokens = await oidc.authorizationCodeGrant(
    provider,
    callback,
    {
      pkceCodeVerifier: flow.verifier,
      expectedState: flow.state,
      expectedNonce: flow.nonce,
      idTokenExpected: true,
    },
    tokenParams,
  );
  const identity = tokens.claims();
  if (
    !identity?.sub?.trim() ||
    identity.sub.length > 200 ||
    tokens.token_type.toLowerCase() !== "bearer"
  ) {
    throw new Error("Invalid OIDC identity");
  }
  const { payload } = await jwtVerify(tokens.access_token, keys, {
    issuer: provider.serverMetadata().issuer,
    audience: config.audience,
    algorithms: ["RS256", "ES256", "ES384"],
    requiredClaims: ["exp", "sub"],
    subject: identity.sub,
  });
  const now = Date.now();
  const expiresAt = Math.min(
    Number(payload.exp) * 1000,
    now + (tokens.expires_in ?? sessionLifetime) * 1000,
    now + sessionLifetime * 1000,
  );
  if (expiresAt <= now) throw new Error("OIDC access token expired");
  const firstName = [identity.given_name, identity.name].find(
    (name): name is string => typeof name === "string" && !!name.trim(),
  );
  return {
    customer: {
      id: identity.sub,
      firstName: firstName?.trim().slice(0, 120) || "Покупатель",
    },
    accessToken: tokens.access_token,
    expiresAt,
  };
}
