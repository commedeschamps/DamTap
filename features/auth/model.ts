export const screens = {
  login: [
    "Вход в аккаунт",
    "С возвращением! Войдите, чтобы продолжить.",
    "Войти",
  ],
  register: [
    "Создать аккаунт",
    "Для регистрации нужны только имя, почта и пароль.",
    "Создать аккаунт",
  ],
  "forgot-password": [
    "Забыли пароль?",
    "Укажите почту, на которую зарегистрирован аккаунт.",
    "Отправить ссылку",
  ],
  "reset-password": [
    "Новый пароль",
    "Введите код из письма и новый пароль.",
    "Сохранить пароль",
  ],
  "verify-email": [
    "Подтвердите почту",
    "Введите код из письма DamTap.",
    "Подтвердить почту",
  ],
} as const;
export type Mode = keyof typeof screens;
export function isMode(value: string): value is Mode {
  return Object.hasOwn(screens, value);
}

export type Field = "firstName" | "email" | "password" | "code";
export const fields: Record<Mode, Field[]> = {
  login: ["email", "password"],
  register: ["firstName", "email", "password"],
  "forgot-password": ["email"],
  "reset-password": ["code", "password"],
  "verify-email": ["code"],
};

export function fieldValue(data: FormData, key: Field) {
  const entry = data.get(key);
  return typeof entry === "string" ? entry : "";
}

export function validate(mode: Mode, data: FormData) {
  const errors: Partial<Record<Field, string>> = {};
  for (const key of fields[mode]) {
    const raw = fieldValue(data, key);
    const value = key === "password" ? raw : raw.trim();
    if (!value)
      errors[key] = {
        firstName: "Укажите имя.",
        email: "Укажите почту.",
        password: "Введите пароль.",
        code: "Введите код из письма.",
      }[key];
    else if (key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value))
      errors.email = "Проверьте адрес почты. Например, name@example.com.";
  }
  return errors;
}

export type Intent = {
  action: "reserve";
  offerId: string;
  quantity: number;
  price: number;
  route: string;
};

export function review(
  intent: Intent,
  offer: { id: string; price: number; quantityLeft: number; endsAt: string },
  now: number,
) {
  if (
    !Number.isSafeInteger(intent.quantity) ||
    intent.quantity < 1 ||
    intent.quantity > 3 ||
    !Number.isFinite(Date.parse(offer.endsAt)) ||
    intent.offerId !== offer.id
  )
    return "Не удалось проверить предложение.";
  if (Date.parse(offer.endsAt) <= now) return "Срок предложения истёк.";
  if (offer.quantityLeft < intent.quantity)
    return offer.quantityLeft === 0
      ? "Все порции разобрали."
      : "Недостаточно порций.";
  return offer.price !== intent.price
    ? "Цена изменилась. Проверьте новую сумму перед подтверждением."
    : "Цена и остаток проверены.";
}
