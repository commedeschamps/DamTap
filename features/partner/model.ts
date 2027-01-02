import { queryString } from "../../shared/api/client";

export const zone = "Asia/Almaty";
export const tabs = {
  overview: "Обзор",
  offers: "Предложения",
  reservations: "Бронирования",
  closeout: "Закрытие дня",
  analytics: "Аналитика",
  settings: "Настройки",
} as const;
export type Tab = keyof typeof tabs;
export const statuses = {
  ACTIVE: "Ожидает выдачи",
  PICKED_UP: "Выдано",
  CANCELLED: "Отменено",
  EXPIRED: "Истекло",
  NO_SHOW: "Неявка",
} as const;
export const offerStatuses = {
  DRAFT: "Черновик",
  PUBLISHED: "Опубликовано",
  SOLD_OUT: "Распродано",
  EXPIRED: "Истекло",
  WITHDRAWN: "Снято",
} as const;
export const pricingPriorities = {
  BALANCED: "Сбалансированный",
  WASTE_REDUCTION: "Меньше списаний",
  REVENUE_RECOVERY: "Максимум выручки",
} as const;
export type PricingPriority = keyof typeof pricingPriorities;
export const pricingStrategies: Readonly<Record<string, string>> = {
  static: "Фиксированная",
  "dynamic-markdown-v1": "Динамическая уценка",
};
export const roles = { OWNER: "Владелец", STAFF: "Сотрудник" } as const;

export const pageSize = 15;
export const maxPage = 100_000;
export const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function ownKey<T extends object>(
  object: T,
  key: string,
): key is keyof T & string {
  return Object.hasOwn(object, key);
}

const calendar = new Intl.DateTimeFormat("en-CA", { timeZone: zone });
const time = new Intl.DateTimeFormat("ru-KZ", {
  timeZone: zone,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const dateTime = new Intl.DateTimeFormat("ru-KZ", {
  timeZone: zone,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const localDate = new Intl.DateTimeFormat("ru-KZ", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});
const appliedDate = new Intl.DateTimeFormat("ru-KZ", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});
export const fullDate = (date: string) => appliedDate.format(new Date(date));
const numbers = new Intl.NumberFormat("ru-KZ");
export const formatNumber = (value: number) => numbers.format(value);
export const money = (value: number) => formatNumber(value) + " ₸";
export const shortDate = (date: string) => localDate.format(new Date(date));
export const pickupDate = (date: string) => dateTime.format(new Date(date));
export const percent = new Intl.NumberFormat("ru-KZ", {
  style: "percent",
  maximumFractionDigits: 1,
});

export function toLocalInput(iso: string) {
  const date = new Date(iso);
  return calendar.format(date) + "T" + time.format(date);
}

function shiftDate(day: string, by: number) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

export function isDate(day: string) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(day);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === day
  );
}

export const tradingDay = (now: Date) => calendar.format(now);

export function defaultPeriod(now: Date) {
  const today = tradingDay(now);
  return { from: shiftDate(today, -13), through: today };
}

export function periodQuery(from: string, through: string) {
  if (!isDate(from) || !isDate(through) || through === "9999-12-31")
    return null;
  const days = (Date.parse(through) - Date.parse(from)) / 86400000 + 1;
  return days >= 1 && days <= 366 ? { from, to: shiftDate(through, 1) } : null;
}

export type Search = Record<string, string | string[] | undefined>;
export type Scope = {
  tab: Tab;
  restaurant?: string;
  location?: string;
  from?: string;
  through?: string;
  day?: string;
  status?: string;
  page?: number;
  locationsPage?: number;
  op?: string;
  id?: string;
};

export function readScope(input: Search): Scope {
  const get = (key: string) =>
    typeof input[key] === "string" ? input[key] : undefined;
  const tab = get("tab") ?? "";
  const status = get("status") ?? "";
  const boundedPage = (key: string) => {
    const value = get(key) ?? "";
    return /^\d{1,6}$/.test(value)
      ? Math.min(Number(value), maxPage)
      : undefined;
  };
  const day = get("day") ?? "";
  return {
    tab: ownKey(tabs, tab) ? tab : "overview",
    restaurant: get("restaurant"),
    location: get("location"),
    from: get("from"),
    through: get("through"),
    day: isDate(day) ? day : undefined,
    status: ownKey(statuses, status) ? status : undefined,
    page: boundedPage("page"),
    locationsPage: boundedPage("locationsPage"),
    op: get("op"),
    id: get("id"),
  };
}

export function href(scope: Scope, changes: Partial<Scope> = {}) {
  const next = { ...scope, ...changes };
  const values = {
    ...next,
    tab: next.tab === "overview" ? undefined : next.tab,
  };
  const query = queryString(values);
  return "/partner" + (query ? "?" + query : "");
}
