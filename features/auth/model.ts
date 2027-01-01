export const screens = {
  login: [
    "Вход в аккаунт",
    "Откройте профиль и историю бронирований.",
    "Войти",
  ],
  register: [
    "Создать аккаунт",
    "В аккаунте можно посмотреть историю бронирований.",
    "Создать аккаунт",
  ],
  "forgot-password": [
    "Забыли пароль?",
    "Восстановить пароль можно на странице сервиса входа.",
    "Перейти к сервису входа",
  ],
  "reset-password": [
    "Новый пароль",
    "Продолжите восстановление пароля в сервисе входа.",
    "Перейти к сервису входа",
  ],
  "verify-email": [
    "Подтвердите почту",
    "Следуйте инструкциям из письма сервиса входа.",
    "Перейти к сервису входа",
  ],
} as const;
export type Mode = keyof typeof screens;
export function isMode(value: string): value is Mode {
  return Object.hasOwn(screens, value);
}

export type EntryMode = "login" | "register";

export function returnPath(value: unknown): string {
  if (
    value === "/account/reservations" ||
    value === "/account/settings" ||
    value === "/account/favorites" ||
    value === "/account/following" ||
    value === "/account/notifications" ||
    value === "/partner" ||
    value === "/admin" ||
    value === "/#business" ||
    (typeof value === "string" &&
      (/^\/offers\/[\w-]{1,36}$/.test(value) ||
        /^\/restaurants\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(
          value,
        )))
  ) {
    return value;
  }
  return "/account";
}

export function authPath(mode: Mode, destination: unknown, error?: string) {
  const returnTo = returnPath(destination);
  const params = new URLSearchParams();
  if (error) params.set("error", error);
  if (returnTo !== "/account") {
    params.set(
      "next",
      returnTo === "/account/reservations" ? "reservations" : returnTo,
    );
  }
  return "/auth/" + mode + (params.size ? "?" + params.toString() : "");
}
