import { cookies } from "next/headers";
import { cache } from "react";
import { cookieName, spring } from "@/features/auth/server/gateway";
import { readConfig } from "@/features/auth/server/config";
import { ApiError, queryString, record } from "@/shared/api/client";
import { pageOf } from "./contract";

const credentials = cache(async () => {
  if (process.env.NEXT_PUBLIC_AUTH_ENABLED !== "true") {
    throw new ApiError("http", 503);
  }
  try {
    const config = readConfig();
    const sessionId = (await cookies()).get(
      cookieName(config, "session"),
    )?.value;
    return { config, sessionId };
  } catch {
    throw new ApiError("http", 503);
  }
});

type Params = Parameters<typeof queryString>[0];
export type PartnerInit = { method: "POST" | "PUT"; body?: object };

export async function partnerRequest(
  path: string,
  params: Params = {},
  init?: PartnerInit,
) {
  const { config, sessionId } = await credentials();
  const query = queryString(params);
  const response = await spring(
    config,
    sessionId,
    "partner/restaurants" + path + (query ? "?" + query : ""),
    {
      method: init?.method ?? "GET",
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
    },
  );
  const requestId = response.headers.get("X-Request-Id");
  if (!response.ok) {
    const problem: unknown = await response.json().catch(() => null);
    throw new ApiError(
      "http",
      response.status,
      record(problem) ? problem : null,
      requestId,
      response.headers.get("Retry-After"),
    );
  }
  return response;
}

export async function getPartner<T>(
  path: string,
  decode: (data: unknown) => T,
  params?: Params,
) {
  const response = await partnerRequest(path, params);
  try {
    return decode(await response.json());
  } catch {
    throw new ApiError(
      "schema",
      response.status,
      null,
      response.headers.get("X-Request-Id"),
    );
  }
}

// Membership and location selectors must include records beyond the first API page.
export async function selector<T>(path: string, decode: (data: unknown) => T) {
  const read = (page: number) =>
    getPartner(path, pageOf(decode), { page, size: 100 });
  const first = await read(0);
  const items = [...first.items];
  for (let page = 1; page * 100 < first.total; page++) {
    const next = await read(page);
    if (!next.items.length) break;
    items.push(...next.items);
  }
  return items;
}

export async function getApplicantStatus() {
  const { config, sessionId } = await credentials();
  const response = await spring(config, sessionId, "partner-applications/me", {
    method: "GET",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new ApiError("http", response.status);
  const value: unknown = await response.json();
  if (
    !record(value) ||
    typeof value.venue !== "string" ||
    typeof value.status !== "string"
  ) {
    throw new ApiError("schema", response.status);
  }
  return {
    venue: value.venue,
    status: value.status,
    reason: typeof value.reason === "string" ? value.reason : null,
  };
}
