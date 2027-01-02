import { NextRequest, NextResponse } from "next/server";
import { backendUrl } from "../../../shared/api/config";
import { maxPhotoBytes, photoId } from "../../offers/model/images";
import { record } from "../../../shared/api/client";
import { authPath, returnPath } from "../model";
import {
  isReservationInput,
  isReservationKey,
  lastHistoryPage,
} from "../reservation-input";
import { readConfig, type AuthConfig } from "./config";
import { completeOidc, startOidc } from "./oidc";
import { flows, flowLifetime, sessions } from "./store";

const privateHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export function cookieName(config: AuthConfig, kind: "flow" | "session") {
  return (config.secure ? "__Host-" : "") + "damtap-" + kind;
}

function cookie(
  response: NextResponse,
  config: AuthConfig,
  kind: "flow" | "session",
  value = "",
  maxAge = 0,
) {
  response.cookies.set(cookieName(config, kind), value, {
    httpOnly: true,
    secure: config.secure,
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

function json(data: unknown) {
  return NextResponse.json(data, { headers: privateHeaders });
}

function problem(status: number, title: string, code?: string) {
  return NextResponse.json(
    { title, status, ...(code ? { code } : {}) },
    {
      status,
      headers: {
        ...privateHeaders,
        "Content-Type": "application/problem+json",
      },
    },
  );
}

function redirect(config: AuthConfig, path: string) {
  return NextResponse.redirect(new URL(path, config.origin), {
    status: 303,
    headers: privateHeaders,
  });
}

async function readBytes(request: NextRequest, limit: number) {
  if (!request.body) return undefined;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => undefined);
        return undefined;
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }
}

async function readBody(request: NextRequest, limit = 1024) {
  const bytes = await readBytes(request, limit);
  if (!bytes) return undefined;
  try {
    const parsed: unknown = JSON.parse(bytes.toString("utf8"));
    return record(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

const uuidPattern = "[\\da-f]{8}(?:-[\\da-f]{4}){3}-[\\da-f]{12}";
const mediaBase = "partner/restaurants/" + photoId + "/offer-photos";
const photoUpload = new RegExp("^" + mediaBase + "$");
const photoPreview = new RegExp("^" + mediaBase + "/" + photoId + "[.]jpg$");
const operationsExport = new RegExp(
  "^partner/restaurants/" + uuidPattern + "/analytics/operations/export$",
  "i",
);
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const strictUuid = new RegExp("^" + uuidPattern + "$", "i");

function operationsExportPath(path: string, params: URLSearchParams) {
  const from = params.get("from");
  const to = params.get("to");
  const locationId = params.get("locationId");
  for (const key of params.keys()) {
    if (key !== "from" && key !== "to" && key !== "locationId") return null;
  }
  if (
    params.getAll("from").length !== 1 ||
    params.getAll("to").length !== 1 ||
    params.getAll("locationId").length > 1 ||
    !from ||
    !to ||
    !isoDatePattern.test(from) ||
    !isoDatePattern.test(to) ||
    (locationId !== null && !strictUuid.test(locationId))
  ) {
    return null;
  }
  const normalized = new URLSearchParams({ from, to });
  if (locationId !== null) normalized.set("locationId", locationId);
  return path + "?" + normalized.toString();
}

async function uploadPhoto(
  request: NextRequest,
  config: AuthConfig,
  sessionId: string | undefined,
  path: string,
) {
  if (!sessions.get(sessionId, config.sessionSecret)) {
    return problem(401, "Войдите снова, чтобы загрузить фото.");
  }
  const type = request.headers.get("Content-Type");
  if (type !== "image/jpeg" && type !== "image/png") {
    return problem(415, "Выберите файл JPEG или PNG.");
  }
  const bytes = await readBytes(request, maxPhotoBytes);
  if (!bytes) return problem(413, "Фото должно занимать не больше 4 МБ.");
  if (!bytes.length) return problem(400, "Файл фото пуст.");
  return spring(config, sessionId, path, {
    method: "POST",
    headers: { "Content-Type": type },
    body: new Uint8Array(bytes),
  });
}

async function callback(request: NextRequest, config: AuthConfig) {
  const flowId = request.cookies.get(cookieName(config, "flow"))?.value;
  const flow = flows.get(flowId, config.sessionSecret);
  if (!flow) {
    const response = redirect(config, "/auth/login?error=expired");
    cookie(response, config, "flow");
    return response;
  }

  const query = request.nextUrl.searchParams;
  if (query.getAll("state").length !== 1 || query.get("state") !== flow.state) {
    return redirect(config, "/auth/login?error=expired");
  }

  flows.delete(flowId, config.sessionSecret);
  let response: NextResponse;
  try {
    if (query.has("error")) {
      throw new Error("Provider rejected authorization");
    }
    const session = await completeOidc(config, flow, request.nextUrl.search);
    const lifetime = Math.floor((session.expiresAt - Date.now()) / 1000);
    if (lifetime < 1) throw new Error("Auth session already expired");

    const previous = request.cookies.get(cookieName(config, "session"))?.value;
    sessions.delete(previous, config.sessionSecret);
    const id = sessions.create(session, config.sessionSecret);
    response = redirect(config, flow.returnTo);
    cookie(response, config, "session", id, lifetime);
  } catch {
    const error =
      query.get("error") === "access_denied" ? "cancelled" : "provider";
    response = redirect(config, authPath(flow.mode, flow.returnTo, error));
  }
  cookie(response, config, "flow");
  return response;
}

export async function spring(
  config: AuthConfig,
  sessionId: string | undefined,
  path: string,
  init: Pick<RequestInit, "method" | "headers" | "body">,
) {
  const session = sessions.get(sessionId, config.sessionSecret);
  if (!session) {
    const response = problem(401, "Требуется вход в аккаунт");
    cookie(response, config, "session");
    return response;
  }

  const requestHeaders = new Headers(init.headers);
  if (!requestHeaders.has("Accept"))
    requestHeaders.set("Accept", "application/json");
  requestHeaders.set("Authorization", "Bearer " + session.accessToken);
  const url = new URL("/api/" + path, backendUrl());
  const timeout = AbortSignal.timeout(config.upstreamTimeoutMs);
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      ...init,
      headers: requestHeaders,
      cache: "no-store",
      redirect: "error",
      signal: timeout,
    });
  } catch {
    if (path.startsWith("administration/")) {
      return timeout.aborted
        ? problem(504, "Сервис администрирования не ответил вовремя")
        : problem(502, "Не удалось связаться с сервисом администрирования");
    }
    if (path === "partner-applications") {
      return timeout.aborted
        ? problem(504, "Сервис заявок не ответил вовремя")
        : problem(502, "Не удалось связаться с сервисом заявок");
    }
    if (path.startsWith("customer/")) {
      return timeout.aborted
        ? problem(504, "Сервис аккаунтов не ответил вовремя")
        : problem(502, "Не удалось связаться с сервисом аккаунтов");
    }
    if (path.startsWith("partner/")) {
      return timeout.aborted
        ? problem(504, "Сервис партнёров не ответил вовремя")
        : problem(502, "Не удалось связаться с сервисом партнёров");
    }
    return timeout.aborted
      ? problem(504, "Сервис бронирования не ответил вовремя")
      : problem(502, "Не удалось связаться с сервисом бронирования");
  }
  const headers = new Headers(privateHeaders);
  for (const name of [
    "Content-Type",
    "Content-Disposition",
    "Retry-After",
    "X-Request-Id",
    "Location",
  ]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  const response = new NextResponse(upstream.body, {
    status: upstream.status,
    headers,
  });
  if (upstream.status === 401) {
    sessions.delete(sessionId, config.sessionSecret);
    cookie(response, config, "session");
  }
  return response;
}

const reservationActionPath =
  /^reservations\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/(?:cancel|pickup-code)$/i;

function isPartnerApplicationInput(
  body: unknown,
): body is { venue: string; email: string } {
  if (!record(body)) return false;
  const keys = Object.keys(body);
  if (keys.length !== 2 || !keys.includes("venue") || !keys.includes("email")) {
    return false;
  }
  const venue = typeof body.venue === "string" ? body.venue.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  return (
    venue.length >= 1 &&
    venue.length <= 100 &&
    email.length >= 3 &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

function historyPath(params: URLSearchParams) {
  const page = params.get("page") ?? "0";
  const size = params.get("size") ?? "20";
  if (
    [...params.keys()].some((key) => key !== "page" && key !== "size") ||
    params.getAll("page").length > 1 ||
    params.getAll("size").length > 1 ||
    !/^\d{1,6}$/.test(page) ||
    Number(page) > lastHistoryPage ||
    !/^\d{1,3}$/.test(size) ||
    Number(size) < 1 ||
    Number(size) > 100
  )
    return null;
  return "v2/reservations?" + new URLSearchParams({ page, size }).toString();
}

const followingPath =
  /^customer\/following\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const notificationReadPath = /^customer\/notifications\/[1-9]\d{0,18}\/read$/;

function customerPath(method: string, path: string, params: URLSearchParams) {
  if (method === "GET") {
    if (path === "customer/following" || path === "customer/notifications") {
      const allowed =
        path === "customer/following" ? ["page"] : ["before", "size"];
      for (const [name, value] of params) {
        if (
          !allowed.includes(name) ||
          params.getAll(name).length !== 1 ||
          !/^\d{1,19}$/.test(value)
        )
          return null;
      }
      return params.size ? path + "?" + params.toString() : path;
    }
    if (
      !params.size &&
      (followingPath.test(path) ||
        [
          "customer/profile",
          "customer/recommendations",
          "customer/notifications/unread",
        ].includes(path))
    )
      return path;
  }
  if (
    method === "POST" &&
    !params.size &&
    (followingPath.test(path) ||
      notificationReadPath.test(path) ||
      [
        "customer/preferences",
        "customer/favorites",
        "customer/favorites/import",
        "customer/notifications/read-all",
      ].includes(path))
  )
    return path;
  return null;
}

export async function handleAuth(request: NextRequest, path: string) {
  const customer = customerPath(
    request.method,
    path,
    request.nextUrl.searchParams,
  );
  const isRead = request.method === "GET";
  const isStart = !isRead && (path === "login" || path === "register");
  const isReservationAction = !isRead && reservationActionPath.test(path);
  const isReservation = request.method === "POST" && path === "reservations";
  const isPartnerApplication =
    request.method === "POST" && path === "partner-applications";
  const isPhotoUpload = !isRead && photoUpload.test(path);
  const isPhotoPreview = isRead && photoPreview.test(path);
  const isOperationsExport = isRead && operationsExport.test(path);
  const routes = isRead
    ? ["session", "callback", "reservations", "v2/reservations"]
    : ["login", "register", "logout", "reservations", "partner-applications"];
  if (
    !routes.includes(path) &&
    !isReservationAction &&
    !isPhotoUpload &&
    !isPhotoPreview &&
    !isOperationsExport &&
    !customer
  ) {
    return problem(404, "Маршрут не найден");
  }
  if (process.env.NEXT_PUBLIC_AUTH_ENABLED !== "true") {
    return path === "session"
      ? json({ customer: null })
      : problem(503, "Вход не включён для этого сайта", "AUTH_DISABLED");
  }

  let config: AuthConfig;
  try {
    config = readConfig();
  } catch {
    return problem(
      503,
      "Настройки входа отсутствуют или некорректны",
      "AUTH_CONFIGURATION",
    );
  }

  try {
    const sessionId = request.cookies.get(cookieName(config, "session"))?.value;
    if (path === "callback") return await callback(request, config);
    if (path === "session") {
      const session = sessions.get(sessionId, config.sessionSecret);
      if (session) {
        return json({
          customer: session.customer,
          expiresIn: Math.max(
            1,
            Math.ceil((session.expiresAt - Date.now()) / 1000),
          ),
        });
      }
      const response = json({ customer: null });
      if (sessionId) cookie(response, config, "session");
      return response;
    }
    if (customer) {
      const authenticated = sessions.get(sessionId, config.sessionSecret);
      if (
        authenticated &&
        request.headers.get("X-DamTap-Customer") !==
          encodeURIComponent(authenticated.customer.id)
      ) {
        return problem(409, "Аккаунт изменился. Обновите страницу.");
      }
      if (isRead)
        return await spring(config, sessionId, customer, { method: "GET" });
    }
    if (isPhotoPreview) {
      return await spring(config, sessionId, path, {
        method: "GET",
        headers: { Accept: "image/jpeg, application/problem+json" },
      });
    }
    if (isOperationsExport) {
      const target = operationsExportPath(path, request.nextUrl.searchParams);
      return target
        ? await spring(config, sessionId, target, {
            method: "GET",
            headers: { Accept: "text/csv, application/problem+json" },
          })
        : problem(400, "Проверьте параметры периода");
    }
    if (isRead) {
      const target =
        path === "v2/reservations"
          ? historyPath(request.nextUrl.searchParams)
          : path;
      return target
        ? await spring(config, sessionId, target, { method: "GET" })
        : problem(400, "Проверьте параметры страницы");
    }

    const origin = request.headers.get("Origin");
    const marker = request.headers.get("X-DamTap-Request");
    if (origin !== config.origin || marker !== "auth") {
      return problem(403, "Действие доступно только на DamTap");
    }
    if (isPhotoUpload)
      return await uploadPhoto(request, config, sessionId, path);
    const type = request.headers.get("Content-Type")?.split(";")[0].trim();
    if (type !== "application/json") {
      return problem(415, "Ожидается JSON");
    }
    const body = await readBody(request, customer ? 4096 : undefined);
    if (customer) {
      if (!body) return problem(400, "Проверьте параметры запроса");
      return await spring(config, sessionId, customer, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    }
    if (isReservation) {
      const key = request.headers.get("Idempotency-Key");
      if (!isReservationInput(body) || !isReservationKey(key)) {
        return problem(400, "Проверьте параметры бронирования");
      }
      return await spring(config, sessionId, path, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(body),
      });
    }
    if (isPartnerApplication) {
      if (!isPartnerApplicationInput(body)) {
        return problem(400, "Проверьте название заведения и контактную почту");
      }
      return await spring(config, sessionId, path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venue: body.venue.trim(),
          email: body.email.trim(),
        }),
      });
    }
    if (!body || Object.keys(body).length !== (isStart ? 1 : 0)) {
      return problem(400, "Проверьте параметры запроса");
    }
    if (isStart) {
      if (
        typeof body.returnTo !== "string" ||
        returnPath(body.returnTo) !== body.returnTo
      ) {
        return problem(400, "Некорректный адрес возврата");
      }
      const authorization = await startOidc(config, path, body.returnTo).catch(
        () => null,
      );
      if (!authorization)
        return problem(
          502,
          "Не удалось начать вход через поставщика авторизации",
          "AUTH_PROVIDER",
        );
      const { flow, authorizationUrl } = authorization;
      const previous = request.cookies.get(cookieName(config, "flow"))?.value;
      flows.delete(previous, config.sessionSecret);
      const response = json({
        ok: true,
        authorizationUrl: authorizationUrl.href,
      });
      cookie(
        response,
        config,
        "flow",
        flows.create(flow, config.sessionSecret),
        flowLifetime,
      );
      return response;
    }
    if (isReservationAction)
      return await spring(config, sessionId, path, { method: "POST" });

    sessions.delete(sessionId, config.sessionSecret);
    flows.delete(
      request.cookies.get(cookieName(config, "flow"))?.value,
      config.sessionSecret,
    );
    const response = json({ ok: true });
    cookie(response, config, "session");
    cookie(response, config, "flow");
    return response;
  } catch {
    return problem(503, "Сервис аккаунтов временно недоступен");
  }
}
