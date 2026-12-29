import { queryString, record } from "../../shared/api/client";
import { maxPage, uuid } from "../partner/model";

export const sections = {
  overview: "Обзор",
  applications: "Заявки партнёров",
  restaurants: "Заведения",
  users: "Пользователи",
  reservations: "Бронирования",
  audit: "Журнал действий",
};

export type Section = keyof typeof sections;
export const sectionOrder: readonly Section[] = [
  "overview",
  "applications",
  "restaurants",
  "users",
  "reservations",
  "audit",
];

export type Directory = Exclude<Section, "overview">;
export type Search = Record<string, string | string[] | undefined>;

export function readSearch(search: Search) {
  function read(name: string, length: number) {
    const value = search[name];
    return typeof value === "string" ? value.trim().slice(0, length) : "";
  }

  const requested = read("section", 20);
  const section = sectionOrder.find((key) => key === requested) ?? "overview";
  const id = read("id", 36);
  const page = read("page", 6);
  return {
    section,
    id: uuid.test(id) ? id : "",
    page: /^\d{1,6}$/.test(page) ? Math.min(Number(page), maxPage) : 0,
    q: read("q", 254),
    status: read("status", 40),
    restaurantId: read("restaurantId", 36),
    customerId: read("customerId", 200),
    from: read("from", 10),
    to: read("to", 10),
  };
}

export type Scope = ReturnType<typeof readSearch>;

export function adminHref(scope: Partial<Scope> = {}) {
  const query = queryString({ ...scope, page: scope.page || undefined });
  return query ? "/admin?" + query : "/admin";
}

export type Row = Record<string, unknown>;

export function row(value: unknown): Row {
  if (!record(value)) throw new Error("Invalid administration response");
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => [key.toLowerCase(), field]),
  );
}

export function rows(value: unknown) {
  if (!Array.isArray(value)) throw new Error("Invalid administration rows");
  return value.map(row);
}

export function text(value: unknown) {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

export const labels: Record<string, string> = {
  PENDING: "На рассмотрении",
  APPROVED: "Одобрено",
  REJECTED: "Отклонено",
  ACTIVE: "Активно",
  SUSPENDED: "Приостановлено",
  CANCELLED: "Отменено",
  PICKED_UP: "Выдано",
  EXPIRED: "Просрочено",
  NO_SHOW: "Не получено",
  OPEN: "Открыт",
  RESOLVED: "Рассмотрен",
  NONE: "Нет спора",
  ADMIN: "Администратор",
  CUSTOMER: "Пользователь",
  OWNER: "Владелец",
  STAFF: "Сотрудник",
  APPLICATION: "Заявка",
  RESTAURANT: "Заведение",
  USER: "Пользователь",
  RESERVATION: "Бронь",
  OFFER: "Предложение",
  APPROVE: "Одобрение заявки",
  REJECT: "Отклонение заявки",
  SUSPEND: "Приостановка",
  RESTORE: "Восстановление",
  COMMENT: "Комментарий",
  OPEN_DISPUTE: "Открытие спора",
  RESOLVE_DISPUTE: "Рассмотрение спора",
  CREATE_OFFER: "Создание предложения",
  SET_PRICE: "Изменение цены",
  LEGACY_PICKUP: "Подтверждение выдачи",
};

export const operations = {
  applications: {
    approve: "Одобрить",
    reject: "Отклонить",
  },
  restaurants: {
    suspend: "Приостановить",
    restore: "Восстановить",
  },
  users: {
    suspend: "Приостановить доступ",
    restore: "Восстановить доступ",
  },
  reservations: {
    COMMENT: "Добавить комментарий",
    OPEN_DISPUTE: "Открыть спор",
    RESOLVE_DISPUTE: "Завершить рассмотрение",
  },
};

export type MutableSection = keyof typeof operations;

export function operationPath(
  section: MutableSection,
  id: string,
  operation: string,
) {
  if (
    !Object.hasOwn(operations, section) ||
    !Object.hasOwn(operations[section], operation)
  ) {
    throw new Error("Unknown administration operation");
  }
  if (!uuid.test(id)) throw new Error("Invalid administration target");
  const resource =
    section === "applications" ? "partner-applications" : section;
  return resource + "/" + id + "/" + operation;
}

export function requiresReason(operation: string) {
  return operation !== "approve" && operation !== "restore";
}
