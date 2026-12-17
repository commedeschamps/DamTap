import { randomBytes } from "node:crypto";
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

class ExpiringStore<T extends { expiresAt: number }> {
  private readonly entries = new Map<string, T>();

  constructor(private readonly capacity: number) {}

  prune() {
    const now = Date.now();
    for (const [id, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(id);
    }
  }

  create(value: T) {
    if (this.entries.size >= this.capacity) {
      this.prune();
      if (this.entries.size >= this.capacity)
        throw new Error("Auth store full");
    }
    const id = randomBytes(32).toString("base64url");
    this.entries.set(id, value);
    return id;
  }

  get(id: string | undefined) {
    if (!id) return undefined;
    const entry = this.entries.get(id);
    if (entry && entry.expiresAt > Date.now()) return entry;
    this.entries.delete(id);
  }

  delete(id: string | undefined) {
    if (id) this.entries.delete(id);
  }

  take(id: string | undefined) {
    const entry = this.get(id);
    this.delete(id);
    return entry;
  }
}

const globalAuth = globalThis as typeof globalThis & {
  damtapAuthStore?: {
    flows: ExpiringStore<Flow>;
    sessions: ExpiringStore<BrowserSession>;
  };
};

// Next can evaluate the same server module in separate route bundles.
if (!globalAuth.damtapAuthStore) {
  const flows = new ExpiringStore<Flow>(1024);
  const sessions = new ExpiringStore<BrowserSession>(4096);
  globalAuth.damtapAuthStore = { flows, sessions };
  setInterval(() => {
    flows.prune();
    sessions.prune();
  }, 60000).unref();
}

export const { flows, sessions } = globalAuth.damtapAuthStore;
