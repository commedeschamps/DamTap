import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import type { Customer } from "../api";
import type { EntryMode } from "../model";

export const flowLifetime = 5 * 60;
export const sessionLifetime = 8 * 60 * 60;

export type Flow = {
  mode: EntryMode;
  returnTo: string;
  state: string;
  nonce: string;
  verifier: string;
  expiresAt: number;
};

export type BrowserSession = {
  customer: Customer;
  accessToken: string;
  expiresAt: number;
};

type Purpose = "flow" | "session";
type SealedPayload<T> = { jti: string; data: T };

function deriveKey(secret: string, purpose: Purpose) {
  return Buffer.from(hkdfSync("sha256", secret, "damtap-auth-v1", purpose, 32));
}

function seal<T>(value: T, secret: string, purpose: Purpose) {
  const iv = randomBytes(12);
  const jti = randomBytes(12).toString("base64url");
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret, purpose), iv);
  cipher.setAAD(Buffer.from(purpose));
  const payload = JSON.stringify({
    jti,
    data: value,
  } satisfies SealedPayload<T>);
  const encrypted = Buffer.concat([
    cipher.update(payload, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFlow(value: unknown): value is Flow {
  return (
    isRecord(value) &&
    (value.mode === "login" || value.mode === "register") &&
    typeof value.returnTo === "string" &&
    typeof value.state === "string" &&
    typeof value.nonce === "string" &&
    typeof value.verifier === "string" &&
    typeof value.expiresAt === "number"
  );
}

function isBrowserSession(value: unknown): value is BrowserSession {
  return (
    isRecord(value) &&
    isRecord(value.customer) &&
    typeof value.customer.id === "string" &&
    typeof value.customer.firstName === "string" &&
    typeof value.accessToken === "string" &&
    typeof value.expiresAt === "number"
  );
}

function unseal<T extends { expiresAt: number }>(
  token: string,
  secret: string,
  purpose: Purpose,
  isValid: (value: unknown) => value is T,
): SealedPayload<T> | undefined {
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return undefined;
  try {
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const body = Buffer.from(parts[3], "base64url");
    if (iv.length !== 12 || tag.length !== 16) return undefined;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      deriveKey(secret, purpose),
      iv,
    );
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(tag);
    const decoded = Buffer.concat([
      decipher.update(body),
      decipher.final(),
    ]).toString("utf8");
    const parsed: unknown = JSON.parse(decoded);
    if (
      !isRecord(parsed) ||
      typeof parsed.jti !== "string" ||
      !isValid(parsed.data)
    ) {
      return undefined;
    }
    return { jti: parsed.jti, data: parsed.data };
  } catch {
    return undefined;
  }
}

class ExpiringStore<T extends { expiresAt: number }> {
  private readonly entries = new Map<string, T>();
  private readonly revoked = new Map<string, number>();

  constructor(
    private readonly capacity: number,
    private readonly purpose: Purpose,
    private readonly isValid: (value: unknown) => value is T,
  ) {}

  prune() {
    const now = Date.now();
    for (const [id, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(id);
    }
    for (const [jti, expiresAt] of this.revoked) {
      if (expiresAt <= now) this.revoked.delete(jti);
    }
  }

  create(value: T, secret?: string) {
    if (secret) return seal(value, secret, this.purpose);
    if (this.entries.size >= this.capacity) {
      this.prune();
      if (this.entries.size >= this.capacity)
        throw new Error("Auth store full");
    }
    const id = randomBytes(32).toString("base64url");
    this.entries.set(id, value);
    return id;
  }

  get(id: string | undefined, secret?: string) {
    if (!id) return undefined;
    if (secret) {
      if (!id.startsWith("v1.")) return undefined;
      const payload = unseal(id, secret, this.purpose, this.isValid);
      if (!payload) return undefined;
      if (this.revoked.has(payload.jti)) return undefined;
      if (payload.data.expiresAt <= Date.now()) return undefined;
      return payload.data;
    }
    const entry = this.entries.get(id);
    if (entry && entry.expiresAt > Date.now()) return entry;
    this.entries.delete(id);
  }

  delete(id: string | undefined, secret?: string) {
    if (!id) return;
    if (secret) {
      if (!id.startsWith("v1.")) return;
      const payload = unseal(id, secret, this.purpose, this.isValid);
      if (!payload || payload.data.expiresAt <= Date.now()) return;
      if (this.revoked.size >= this.capacity) this.prune();
      if (this.revoked.size >= this.capacity) {
        const oldest = this.revoked.keys().next().value;
        if (oldest !== undefined) this.revoked.delete(oldest);
      }
      this.revoked.set(payload.jti, payload.data.expiresAt);
      return;
    }
    this.entries.delete(id);
  }

  take(id: string | undefined, secret?: string) {
    const entry = this.get(id, secret);
    this.delete(id, secret);
    return entry;
  }
}

export function createAuthStore() {
  return {
    flows: new ExpiringStore<Flow>(1024, "flow", isFlow),
    sessions: new ExpiringStore<BrowserSession>(
      4096,
      "session",
      isBrowserSession,
    ),
  };
}

const globalAuth = globalThis as typeof globalThis & {
  damtapAuthStore?: ReturnType<typeof createAuthStore>;
};

// Next can evaluate the same server module in separate route bundles.
if (!globalAuth.damtapAuthStore) {
  const store = createAuthStore();
  globalAuth.damtapAuthStore = store;
  setInterval(() => {
    store.flows.prune();
    store.sessions.prune();
  }, 60000).unref();
}

export const { flows, sessions } = globalAuth.damtapAuthStore;
