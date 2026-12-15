import { DEMO_SESSION_LIFETIME_MS } from "./offers";

export const DEMO_SESSION_COOKIE = "damtap-demo-start";
export const DEMO_SESSION_HEADER = "x-damtap-demo-start";

/** Keep live demo deadlines stable; renew after the entire batch has ended. */
export function demoSessionStart(
  value: string | null | undefined,
  now: number,
) {
  if (!value || !/^\d{13}$/.test(value)) return now;
  const start = Number(value);
  return Number.isSafeInteger(start) &&
    start <= now &&
    now - start < DEMO_SESSION_LIFETIME_MS
    ? start
    : now;
}
