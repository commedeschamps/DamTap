import { cookies } from "next/headers";
import { cache } from "react";
import { readConfig } from "@/features/auth/server/config";
import { cookieName, spring } from "@/features/auth/server/gateway";
import { ApiError, queryString, record } from "@/shared/api/client";
import { applicationsPage } from "./contract";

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
export type AdminInit = { method: "POST"; body?: object };

export async function adminRequest(
  path: string,
  params: Params = {},
  init?: AdminInit,
) {
  const { config, sessionId } = await credentials();
  const query = queryString(params);
  const response = await spring(
    config,
    sessionId,
    "administration/partner-applications" + path + (query ? "?" + query : ""),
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

export async function getAdminApplications(page: number, size: number) {
  const response = await adminRequest("", { page, size });
  try {
    return applicationsPage(await response.json());
  } catch {
    throw new ApiError(
      "schema",
      response.status,
      null,
      response.headers.get("X-Request-Id"),
    );
  }
}
