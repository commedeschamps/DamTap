import { privatePost } from "@/features/auth/api";
import { requestApi } from "@/shared/api/client";

export const customerChanged = "damtap-customer-change";

export function broadcastCustomerChange() {
  try {
    localStorage.setItem(customerChanged, crypto.randomUUID());
  } catch {
    // Account persistence is independent of browser storage.
  }
}

export function customerRequest<T>(
  subject: string,
  path: string,
  decode: (data: unknown) => T,
  options: { body?: unknown; signal?: AbortSignal } = {},
) {
  const { body, signal } = options;
  const post = body === undefined ? undefined : privatePost(body);
  return requestApi("/api/auth/customer/" + path, decode, {
    ...post,
    signal,
    headers: {
      ...post?.headers,
      "X-DamTap-Customer": encodeURIComponent(subject),
    },
  });
}
