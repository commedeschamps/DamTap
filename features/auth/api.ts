import { ApiError, record, requestApi } from "../../shared/api/client";
import { fieldValue, type Mode } from "./model";

export type Customer = { id: string; firstName: string };
type Credentials = { email: string; password: string };
type Commands = {
  login: Credentials;
  register: Credentials & { firstName: string };
  "forgot-password": { email: string };
  "reset-password": { code: string; password: string };
  "verify-email": { code: string };
  logout: Record<string, never>;
};

export function session(signal?: AbortSignal) {
  return requestApi(
    "/api/auth/session",
    (data) => {
      if (!record(data)) throw new Error();
      const user = data.customer;
      if (user === null) return null;
      if (
        !record(user) ||
        typeof user.id !== "string" ||
        !user.id.trim() ||
        typeof user.firstName !== "string" ||
        !user.firstName.trim()
      )
        throw new Error();
      return { id: user.id, firstName: user.firstName };
    },
    { signal },
  );
}

export function command<K extends keyof Commands>(
  mode: K,
  body: Commands[K],
  signal?: AbortSignal,
) {
  return requestApi(
    "/api/auth/" + mode,
    (data) => {
      if (!record(data) || data.ok !== true) throw new Error();
    },
    { method: "POST", body, signal, headers: { "X-DamTap-Request": "auth" } },
  );
}

export function payload(mode: Mode, data: FormData) {
  const email = fieldValue(data, "email").trim();
  const password = fieldValue(data, "password");
  const code = fieldValue(data, "code").trim();
  switch (mode) {
    case "login":
      return command(mode, { email, password });
    case "register":
      return command(mode, {
        email,
        password,
        firstName: fieldValue(data, "firstName").trim(),
      });
    case "forgot-password":
      return command(mode, { email });
    case "reset-password":
      return command(mode, { password, code });
    case "verify-email":
      return command(mode, { code });
  }
}

export function failure(error: unknown, mode?: Mode) {
  if (error instanceof ApiError) {
    if (error.status === 401 && mode === "login")
      return "Неверная почта или пароль. Проверьте данные или восстановите пароль.";
    if ([400, 401, 422].includes(error.status))
      return mode === "reset-password" || mode === "verify-email"
        ? "Проверьте код из письма. Возможно, он устарел."
        : "Проверьте введённые данные и попробуйте снова.";
    if (
      error.status === 429 ||
      error.kind === "network" ||
      error.kind === "timeout"
    )
      return error.message;
  }
  return "Сервис аккаунтов недоступен. Попробуйте позже или продолжите просмотр без входа.";
}
