import { ApiError, record, requestApi } from "../../shared/api/client";
import { returnPath, type EntryMode } from "./model";

export type Customer = { id: string; firstName: string };

export function session(signal?: AbortSignal) {
  return requestApi(
    "/api/auth/session",
    (data) => {
      if (!record(data)) throw new Error();
      const { customer, expiresIn } = data;
      if (customer === null) return null;
      if (
        !record(customer) ||
        typeof customer.id !== "string" ||
        !customer.id.trim() ||
        typeof customer.firstName !== "string" ||
        !customer.firstName.trim() ||
        typeof expiresIn !== "number" ||
        !Number.isSafeInteger(expiresIn) ||
        expiresIn < 1 ||
        expiresIn > 28800
      ) {
        throw new Error();
      }
      return {
        customer: { id: customer.id, firstName: customer.firstName },
        expiresIn,
      };
    },
    { signal },
  );
}

export function privatePost(body: unknown) {
  return {
    body,
    method: "POST" as const,
    headers: { "X-DamTap-Request": "auth" },
  };
}

export function start(mode: EntryMode, returnTo: string) {
  return requestApi(
    "/api/auth/" + mode,
    (data) => {
      if (
        !record(data) ||
        data.ok !== true ||
        typeof data.authorizationUrl !== "string"
      ) {
        throw new Error();
      }
      const url = new URL(data.authorizationUrl);
      if (url.protocol !== "https:" || url.username || url.password) {
        throw new Error();
      }
      return url.href;
    },
    privatePost({ returnTo: returnPath(returnTo) }),
  );
}

export function endSession() {
  return requestApi(
    "/api/auth/logout",
    (data) => {
      if (!record(data) || data.ok !== true) throw new Error();
    },
    privatePost({}),
  );
}

export function applyPartner(input: { venue: string; email: string }) {
  return requestApi(
    "/api/auth/partner-applications",
    (data) => {
      if (
        !record(data) ||
        typeof data.id !== "string" ||
        !data.id.trim() ||
        typeof data.createdAt !== "string" ||
        !Number.isFinite(Date.parse(data.createdAt))
      ) {
        throw new Error();
      }
      return { id: data.id, createdAt: data.createdAt };
    },
    privatePost(input),
  );
}

export function failure(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.problem?.authCode ?? error.problem?.code) {
      case "AUTH_DISABLED":
        return "Вход не включён для этого сайта.";
      case "AUTH_CONFIGURATION":
        return "Не настроен вход в DamTap. Обратитесь к администратору сайта.";
      case "AUTH_PROVIDER":
        return "Поставщик авторизации не ответил или отклонил запрос. Попробуйте позже.";
    }
    if (
      error.status === 429 ||
      error.kind === "network" ||
      error.kind === "timeout"
    ) {
      return error.message;
    }
  }
  return "Сервис аккаунтов недоступен. Попробуйте позже или продолжите просмотр без входа.";
}
