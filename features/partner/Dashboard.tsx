import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  BarChart3,
  CalendarCheck,
  LayoutDashboard,
  MapPin,
  Package,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CircleAlert,
  Store,
  ShieldCheck,
} from "lucide-react";
import Logo from "@/components/Logo";
import { buttonClass, textLink } from "@/components/ui/actions";
import { inputField } from "@/components/ui/fields";
import { authPath } from "@/features/auth/model";
import { ApiError } from "@/shared/api/client";
import type { Location, Restaurant } from "./contract";
import { href, maxPage, ownKey, roles, tabs, type Scope } from "./model";
import styles from "./Dashboard.module.css";

const icons = {
  overview: LayoutDashboard,
  offers: Package,
  reservations: CalendarCheck,
  analytics: BarChart3,
  settings: Settings,
};

export const panel = "min-w-0 rounded-card border border-border bg-surface";
export const label = "grid min-w-0 gap-1.5 text-label font-bold";
export const fieldClass = inputField + " w-full";
export const compactButton = buttonClass("outline", "px-4");

export function Hidden({
  scope,
  omit = [],
}: {
  scope: Scope;
  omit?: (keyof Scope)[];
}) {
  const ignore = new Set<string>([
    "page",
    "locationsPage",
    "op",
    "id",
    ...omit,
  ]);
  return Object.entries(scope).map(([key, value]) =>
    ignore.has(key) || value === undefined ? null : (
      <input
        key={key}
        type="hidden"
        name={key}
        value={value}
      />
    ),
  );
}

export function Select({ children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="relative block min-w-0">
      <select
        {...props}
        className={fieldClass + " appearance-none pr-9"}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        size={15}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-text-muted"
      />
    </span>
  );
}

function scopes({
  scope,
  restaurants,
  locations,
}: {
  scope: Scope;
  restaurants: Restaurant[];
  locations: Location[];
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-end gap-3">
      <Form
        action="/partner"
        prefetch={false}
        className="flex min-w-0 grow items-end gap-2 sm:grow-0"
      >
        <Hidden
          scope={scope}
          omit={["restaurant", "location", "status"]}
        />
        <label className={label + " min-w-0 flex-1 sm:w-52"}>
          <span className="flex items-center gap-1.5">
            <Store
              size={14}
              aria-hidden
            />{" "}
            Заведение
          </span>
          <Select
            name="restaurant"
            aria-label="Заведение"
            defaultValue={scope.restaurant}
          >
            {restaurants.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </Select>
        </label>
        <button
          className={compactButton}
          type="submit"
        >
          Открыть
        </button>
      </Form>
      {scope.tab !== "settings" && locations.length > 0 && (
        <Form
          action="/partner"
          prefetch={false}
          className="flex min-w-0 grow items-end gap-2 sm:grow-0"
        >
          <Hidden
            scope={scope}
            omit={["location"]}
          />
          <label className={label + " min-w-0 flex-1 sm:w-48"}>
            <span className="flex items-center gap-1.5">
              <MapPin
                size={14}
                aria-hidden
              />{" "}
              Точка
            </span>
            <Select
              name="location"
              aria-label="Точка"
              defaultValue={scope.location}
            >
              <option value="">Все точки</option>
              {locations.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.name}
                </option>
              ))}
            </Select>
          </label>
          <button
            className={compactButton}
            type="submit"
          >
            Применить
          </button>
        </Form>
      )}
    </div>
  );
}

export function Frame({
  scope,
  active,
  restaurants,
  locations,
  children,
}: {
  scope: Scope;
  active: Restaurant;
  restaurants: Restaurant[];
  locations: Location[];
  children: ReactNode;
}) {
  return (
    <div
      className={
        styles.shell +
        " min-h-dvh bg-surface-subtle lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)]"
      }
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-small focus:bg-white focus:p-3"
      >
        К содержимому
      </a>
      <aside className="border-b border-border bg-surface px-4 py-3 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0 lg:p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 lg:mb-8">
          <Link
            href={href({ tab: "overview", restaurant: active.id })}
            aria-label="DamTap, обзор кабинета"
          >
            <Logo />
          </Link>
          <Link
            href="/offers"
            className={textLink + " lg:hidden"}
          >
            <ArrowLeft
              size={16}
              aria-hidden
            />{" "}
            Маркетплейс
          </Link>
        </div>
        <nav
          aria-label="Кабинет партнёра"
          className="mt-2 grid grid-cols-2 gap-1 min-[360px]:grid-cols-3 sm:flex sm:flex-wrap lg:mt-0 lg:grid lg:grid-cols-1"
        >
          {Object.keys(tabs).map((tab) => {
            if (!ownKey(tabs, tab)) return null;
            const Icon = icons[tab];
            const current = scope.tab === tab;
            return (
              <Link
                key={tab}
                href={href(scope, {
                  tab,
                  status: undefined,
                  page: undefined,
                  locationsPage: undefined,
                  op: undefined,
                  id: undefined,
                })}
                prefetch={false}
                aria-current={current ? "page" : undefined}
                className={[
                  "flex min-h-control items-center gap-1.5 rounded-small px-2 text-meta font-bold",
                  "sm:gap-2 sm:px-3 lg:text-label",
                  current
                    ? "bg-primary text-white"
                    : "text-text hover:bg-surface-subtle",
                ].join(" ")}
              >
                <Icon
                  size={16}
                  aria-hidden
                  className="shrink-0"
                />{" "}
                {tabs[tab]}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden lg:block">
          <Link
            href="/offers"
            className={textLink}
          >
            <ArrowLeft
              size={17}
              aria-hidden
            />{" "}
            Маркетплейс
          </Link>
        </div>
      </aside>
      <main
        id="main"
        className="min-w-0"
      >
        <header className="border-b border-border bg-surface px-4 py-4 sm:px-7 lg:px-9">
          <div className="mx-auto flex w-full max-w-[88rem] flex-wrap items-end justify-between gap-3">
            {scopes({ scope, restaurants, locations })}
            <span className="hidden min-h-control items-center gap-2 text-label font-bold text-muted-readable lg:flex">
              <ShieldCheck
                size={16}
                aria-hidden
              />{" "}
              {roles[active.role]}
            </span>
          </div>
        </header>
        <div className="mx-auto grid max-w-[88rem] gap-5 px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1
              className={
                styles.title +
                " text-dialog font-semibold text-primary-dark sm:text-page-compact"
              }
            >
              {tabs[scope.tab]}
            </h1>
            <span className="inline-flex items-center gap-1.5 text-meta font-bold text-muted-readable lg:hidden">
              <ShieldCheck
                size={15}
                aria-hidden
              />{" "}
              {roles[active.role]}
            </span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={panel}>
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-4 pb-3 sm:px-5">
        <div>
          <h2 className="text-title leading-tight font-extrabold">{title}</h2>
          {subtitle && (
            <p className="mt-1 text-meta text-muted-readable">{subtitle}</p>
          )}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Table({
  name,
  columns,
  children,
}: {
  name: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={name}
      className="max-w-full overflow-x-auto"
    >
      <table className="w-full border-collapse text-left text-label tabular-nums">
        <thead className="border-y border-border bg-surface-subtle text-meta text-muted-readable">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-4 py-2.5 font-bold whitespace-nowrap sm:px-5"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border [&_td]:px-4 [&_td]:py-2.5 sm:[&_td]:px-5">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({
  scope,
  page,
  total,
  size,
  name = "page",
}: {
  scope: Scope;
  page: number;
  total: number;
  size: number;
  name?: "page" | "locationsPage";
}) {
  const last = Math.max(0, Math.min(maxPage, Math.ceil(total / size) - 1));
  if (last === 0 && page === 0) return null;
  const target = (target: number) =>
    href(scope, { [name]: target, id: undefined, op: undefined });
  return (
    <nav
      aria-label={
        name === "locationsPage" ? "Страницы точек" : "Страницы списка"
      }
      className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2"
    >
      <span className="text-meta text-muted-readable">
        Страница {page + 1} из {last + 1}
      </span>
      <span className="flex items-center gap-4">
        {page > 0 && (
          <Link
            href={target(Math.min(last, page - 1))}
            className={textLink}
          >
            <ChevronLeft
              size={17}
              aria-hidden
            />{" "}
            Назад
          </Link>
        )}
        {page < last && (
          <Link
            href={target(page + 1)}
            className={textLink}
          >
            Далее{" "}
            <ChevronRight
              size={17}
              aria-hidden
            />
          </Link>
        )}
      </span>
    </nav>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="px-4 py-6 text-label text-muted-readable sm:px-5">
      {children}
    </p>
  );
}

export function Status({
  text,
  tone = "neutral",
}: {
  text: string;
  tone?: "success" | "warm" | "neutral";
}) {
  const colors = {
    success: "bg-green-soft text-success",
    warm: "bg-sale-soft text-warning",
    neutral: "bg-surface-subtle text-muted-readable",
  };
  return (
    <span
      className={
        "inline-block rounded-small px-2 py-1 text-meta leading-tight font-bold " +
        colors[tone]
      }
    >
      {text}
    </span>
  );
}

export function Problem({ error, retry }: { error: unknown; retry: string }) {
  const status = error instanceof ApiError ? error.status : 0;
  const login = status === 401;
  const inaccessible = status === 403 || status === 404;
  return (
    <div
      role="alert"
      className={panel + " grid max-w-2xl gap-2 p-5"}
    >
      <CircleAlert
        aria-hidden
        size={21}
        className="text-error"
      />
      <h2 className="text-title font-extrabold">
        {login
          ? "Войдите в аккаунт"
          : inaccessible
            ? "Нет доступа к записи"
            : "Не удалось загрузить данные"}
      </h2>
      <p className="text-label text-muted-readable">
        {login
          ? "Для работы в кабинете нужна действующая сессия DamTap."
          : inaccessible
            ? "Проверьте доступ к заведению или выберите другую точку."
            : "Попробуйте ещё раз. Если ошибка повторится, обратитесь в поддержку."}
      </p>
      <div>
        <Link
          href={login ? authPath("login", "/partner") : retry}
          className={buttonClass()}
        >
          {login ? "Войти" : inaccessible ? "К выбору заведения" : "Повторить"}
        </Link>
      </div>
    </div>
  );
}

export function Standalone({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      className={
        styles.shell + " min-h-dvh bg-surface-subtle px-4 py-6 sm:px-8"
      }
    >
      <div className="mx-auto grid max-w-3xl gap-6">
        <div className="flex flex-wrap items-center justify-between">
          <Link
            href="/"
            aria-label="DamTap, главная"
          >
            <Logo />
          </Link>
          <Link
            href="/offers"
            className={textLink}
          >
            <ArrowLeft
              size={17}
              aria-hidden
            />{" "}
            Маркетплейс
          </Link>
        </div>
        <h1
          className={
            styles.title +
            " text-section-compact font-semibold text-primary-dark"
          }
        >
          Кабинет партнёра
        </h1>
        {children}
      </div>
    </main>
  );
}
