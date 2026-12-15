export type ApiFailure =
  | "http"
  | "network"
  | "timeout"
  | "cancelled"
  | "json"
  | "schema";
function failureMessage(kind: ApiFailure, status: number) {
  if (kind === "schema" || kind === "json") {
    return "Сервер вернул некорректные данные. Попробуйте ещё раз.";
  }
  if (kind === "network") {
    return "Не удалось связаться с сервером. Попробуйте позже.";
  }

  switch (status) {
    case 400:
      return "Проверьте параметры поиска.";
    case 401:
      return "Требуется вход в аккаунт.";
    case 403:
      return "Доступ к этому действию закрыт.";
    case 404:
      return "Предложение не найдено.";
    case 409:
      return "Данные изменились. Обновите страницу.";
    case 429:
      return "Слишком много запросов. Попробуйте позже.";
    default:
      return kind === "timeout"
        ? "Сервер не ответил вовремя. Попробуйте ещё раз."
        : "Сервис временно недоступен. Попробуйте позже.";
  }
}

export class ApiError extends Error {
  constructor(
    public readonly kind: ApiFailure,
    public readonly status: number = 0,
    public readonly problem: Readonly<Record<string, unknown>> | null = null,
    public readonly requestId: string | null = null,
    public readonly retryAfter: string | null = null,
  ) {
    super(failureMessage(kind, status));
    this.name = "ApiError";
  }
}

export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function queryString(
  values: Readonly<Record<string, string | number | boolean | undefined>>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params.toString();
}

type Options = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: HeadersInit;
};
/** A decoder is mandatory. Reads retry once on transient failures; writes never retry. */
export async function requestApi<T>(
  url: string,
  decode: (value: unknown) => T,
  options: Options = {},
): Promise<T> {
  const method = options.method ?? "GET";

  for (let attempt = 0; ; attempt++) {
    const timeout = AbortSignal.timeout(options.timeoutMs ?? 8000);
    const signal = options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout;

    try {
      const headers = new Headers(options.headers);
      headers.set("Accept", "application/json");
      if (options.body !== undefined)
        headers.set("Content-Type", "application/json");
      const response = await fetch(url, {
        method,
        headers,
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal,
        cache: "no-store",
        redirect: "error",
        credentials: "same-origin",
      });

      const requestId = response.headers.get("X-Request-Id");
      const payload: unknown = await response.json().catch(() => {
        if (response.ok)
          throw new ApiError("json", response.status, null, requestId);
        return null;
      });
      if (!response.ok) {
        throw new ApiError(
          "http",
          response.status,
          record(payload) ? payload : null,
          requestId,
          response.headers.get("Retry-After"),
        );
      }

      try {
        return decode(payload);
      } catch (cause) {
        if (cause instanceof ApiError) throw cause;
        throw new ApiError("schema", response.status, null, requestId);
      }
    } catch (cause) {
      const error =
        cause instanceof ApiError
          ? cause
          : new ApiError(
              options.signal?.aborted
                ? "cancelled"
                : timeout.aborted
                  ? "timeout"
                  : "network",
            );

      const transient =
        error.kind === "network" ||
        error.kind === "timeout" ||
        [502, 503, 504].includes(error.status);
      if (
        method !== "GET" ||
        attempt >= 1 ||
        options.signal?.aborted ||
        !transient
      ) {
        throw error;
      }

      await new Promise<void>((resolve) => setTimeout(resolve, 200));
    }
  }
}
