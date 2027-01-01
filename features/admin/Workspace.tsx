import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  LayoutDashboard,
  Store,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import Logo from "@/components/Logo";
import { buttonClass, textLink } from "@/components/ui/actions";
import { Empty, panel, Table } from "@/features/partner/Dashboard";
import { pickupDate } from "@/features/partner/model";
import ConfirmAction from "./ConfirmAction";
import styles from "./Workspace.module.css";
import {
  adminHref,
  labels,
  operations,
  row,
  rows,
  sections,
  sectionOrder,
  text,
  type Directory,
  type Row,
  type Scope,
  type Section,
} from "./model";

const icons = {
  overview: LayoutDashboard,
  applications: ClipboardList,
  restaurants: Store,
  users: Users,
  reservations: CalendarCheck,
  audit: BookOpen,
};

export function Workspace({
  section,
  children,
}: {
  section: Section;
  children: ReactNode;
}) {
  return (
    <div className={styles.workspace + " min-h-dvh bg-surface-subtle lg:grid"}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-100 focus:rounded-button focus:bg-surface focus:p-3"
      >
        Перейти к содержимому
      </a>
      <aside className="border-b border-border bg-surface lg:border-r lg:border-b-0">
        <div className="grid gap-4 px-4 py-4 lg:sticky lg:top-0 lg:gap-7 lg:px-5 lg:py-6">
          <div className="flex flex-wrap items-center justify-between gap-3 lg:grid">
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
                aria-hidden
                size={16}
              />{" "}
              Маркетплейс
            </Link>
          </div>
          <nav
            aria-label="Разделы администрирования"
            className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1"
          >
            {sectionOrder.map((key) => {
              const Icon = icons[key];
              const active = section === key;
              return (
                <Link
                  key={key}
                  href={adminHref({ section: key })}
                  aria-current={active ? "page" : undefined}
                  className={
                    "flex min-h-control items-center gap-2 rounded-small px-3 text-label font-bold " +
                    (active
                      ? "bg-sage text-primary-dark"
                      : "text-text hover:bg-surface-subtle")
                  }
                >
                  <Icon
                    aria-hidden
                    size={17}
                  />
                  {sections[key]}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>
      <main
        id="main"
        className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 sm:px-7 lg:px-9 lg:py-8"
      >
        <header className="mb-5 border-b border-border pb-4">
          <h1 className="text-section-compact font-extrabold text-primary-dark">
            {sections[section]}
          </h1>
        </header>
        {children}
      </main>
    </div>
  );
}

const columns = {
  id: "Идентификатор",
  venue: "Заведение",
  email: "Контакт",
  status: "Статус",
  created_at: "Создано",
  action: "Действие",
  occurred_at: "Время",
  actor_id: "Администратор",
  target_type: "Объект",
  target_id: "Идентификатор объекта",
  reason: "Причина / комментарий",
  rejected_reason: "Причина отказа",
  change_summary: "Изменение",
  correlation_id: "ID запроса",
  subject: "OIDC subject",
  role: "Роль",
  name: "Название",
  applicant_id: "Заявитель",
  restaurant_id: "Заведение",
  customer_id: "Покупатель",
  offer_id: "Предложение",
  quantity: "Порции",
  unit_price: "Цена за порцию",
  confirmed_value_kzt: "Сумма брони",
  paid_amount_kzt: "Получено при выдаче",
  paid_recorded_at: "Оплата записана",
  title: "Предложение",
  district: "Район",
  address: "Адрес",
  ends_at: "Окончание выдачи",
  quantity_left: "Остаток",
  dispute_status: "Спор",
  application_id: "Заявка",
  cancelled_at: "Отменено",
  picked_up_at: "Выдано",
  no_show_at: "Не получено",
  expired_at: "Просрочено",
};

type Field = keyof typeof columns;

const listing: Record<Directory, Field[]> = {
  applications: ["venue", "email", "status", "created_at"],
  restaurants: ["name", "status", "application_id"],
  users: ["subject", "role", "status", "created_at"],
  reservations: ["id", "title", "status", "quantity", "created_at"],
  audit: ["action", "target_type", "actor_id", "occurred_at"],
};

const statusOptions: Record<Directory, string[]> = {
  applications: ["PENDING", "APPROVED", "REJECTED"],
  restaurants: ["ACTIVE", "SUSPENDED"],
  users: ["ACTIVE", "SUSPENDED"],
  reservations: ["ACTIVE", "PICKED_UP", "CANCELLED", "EXPIRED", "NO_SHOW"],
  audit: [
    "APPROVE",
    "REJECT",
    "SUSPEND",
    "RESTORE",
    "COMMENT",
    "OPEN_DISPUTE",
    "RESOLVE_DISPUTE",
    "CREATE_OFFER",
    "SET_PRICE",
    "LEGACY_PICKUP",
  ],
};

const detailFields: Record<Directory, Field[]> = {
  applications: [
    "id",
    ...listing.applications,
    "applicant_id",
    "restaurant_id",
    "rejected_reason",
  ],
  restaurants: ["id", ...listing.restaurants],
  users: ["id", ...listing.users],
  reservations: [
    ...listing.reservations,
    "unit_price",
    "confirmed_value_kzt",
    "paid_amount_kzt",
    "paid_recorded_at",
    "customer_id",
    "restaurant_id",
    "offer_id",
    "dispute_status",
  ],
  audit: [
    "id",
    ...listing.audit,
    "target_id",
    "change_summary",
    "reason",
    "correlation_id",
  ],
};

function Value({ field, value }: { field: Field; value: unknown }) {
  const content = text(value);
  if (!content && field === "paid_amount_kzt") return <>Оплата не записана</>;
  if (!content) return <span aria-label="Нет данных">—</span>;
  if (field.endsWith("_at") && Number.isFinite(Date.parse(content)))
    return (
      <time
        dateTime={content}
        className="whitespace-nowrap"
      >
        {pickupDate(content)}
      </time>
    );
  if (field === "unit_price" || field.endsWith("_kzt")) return <>{content} ₸</>;
  if (field === "status" || field === "dispute_status") {
    let color = "bg-surface-subtle text-text";
    if (["APPROVED", "PICKED_UP", "ACTIVE", "RESOLVED"].includes(content)) {
      color = "bg-green-soft text-success";
    }
    if (["REJECTED", "SUSPENDED", "EXPIRED", "NO_SHOW"].includes(content)) {
      color = "bg-surface-subtle text-error";
    }
    return (
      <span
        className={
          "inline-block rounded-pill px-2.5 py-1 text-meta font-bold whitespace-nowrap " +
          color
        }
      >
        {labels[content] ?? content}
      </span>
    );
  }
  if (["role", "action", "target_type"].includes(field))
    return <>{labels[content] ?? content}</>;
  return <span className="break-words">{content}</span>;
}

function DataTable({
  name,
  fields,
  data,
  link,
}: {
  name: string;
  fields: Field[];
  data: Row[];
  link?: (id: string) => string;
}) {
  if (!data.length) return <Empty>Нет записей.</Empty>;
  return (
    <Table
      name={name}
      columns={fields.map((field) => columns[field])}
    >
      {data.map((item, index) => (
        <tr key={text(item.id) || index}>
          {fields.map((field, column) => (
            <td
              key={field}
              className={column === 0 ? "font-bold" : undefined}
            >
              {column === 0 && link ? (
                <Link
                  href={link(text(item.id))}
                  className="text-primary-dark underline-offset-4 hover:underline"
                >
                  <Value
                    field={field}
                    value={item[field]}
                  />
                </Link>
              ) : (
                <Value
                  field={field}
                  value={item[field]}
                />
              )}
            </td>
          ))}
        </tr>
      ))}
    </Table>
  );
}

const control =
  "min-h-control min-w-0 rounded-small border border-control-border bg-surface px-3";

function Filters({ section, scope }: { section: Directory; scope: Scope }) {
  const statusName = section === "audit" ? "Действие" : "Статус";
  return (
    <form
      action="/admin"
      className="grid gap-3 border-b border-border p-4 text-label sm:flex sm:flex-wrap sm:items-end"
    >
      <input
        type="hidden"
        name="section"
        value={section}
      />
      <label className="grid min-w-0 gap-1 font-bold sm:flex-1">
        {section === "reservations" ? "Идентификатор брони" : "Поиск"}
        <input
          type="search"
          name="q"
          defaultValue={scope.q}
          maxLength={254}
          className={control}
        />
      </label>
      <label className="grid gap-1 font-bold">
        {statusName}
        <select
          name="status"
          defaultValue={scope.status}
          className={control}
        >
          <option value="">Все</option>
          {statusOptions[section].map((value) => (
            <option
              key={value}
              value={value}
            >
              {labels[value]}
            </option>
          ))}
        </select>
      </label>
      {section === "reservations" && (
        <>
          <label className="grid gap-1 font-bold">
            Покупатель
            <input
              name="customerId"
              defaultValue={scope.customerId}
              maxLength={200}
              className={control}
            />
          </label>
          <label className="grid gap-1 font-bold">
            ID заведения
            <input
              name="restaurantId"
              defaultValue={scope.restaurantId}
              maxLength={36}
              className={control}
            />
          </label>
          <label className="grid gap-1 font-bold">
            Дата с
            <input
              type="date"
              name="from"
              defaultValue={scope.from}
              className={control}
            />
          </label>
          <label className="grid gap-1 font-bold">
            До даты
            <input
              type="date"
              name="to"
              defaultValue={scope.to}
              className={control}
            />
          </label>
        </>
      )}
      <div className="flex items-center gap-3">
        <button
          className={buttonClass()}
          type="submit"
        >
          Найти
        </button>
        <Link
          className={textLink}
          href={adminHref({ section })}
        >
          Сбросить
        </Link>
      </div>
    </form>
  );
}

export function DirectoryList({
  section,
  scope,
  data,
}: {
  section: Directory;
  scope: Scope;
  data: { items: Row[]; total: number; size: number };
}) {
  const last = Math.max(
    0,
    Math.min(100_000, Math.ceil(data.total / data.size) - 1),
  );
  return (
    <section className={panel}>
      <Filters
        key={adminHref(scope)}
        section={section}
        scope={scope}
      />
      <DataTable
        name={sections[section]}
        fields={listing[section]}
        data={data.items}
        link={(id) => adminHref({ ...scope, id })}
      />
      <nav
        aria-label="Страницы результатов"
        className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-meta"
      >
        <p>
          Найдено {data.total} · Страница {scope.page + 1} из {last + 1}
        </p>
        <div className="flex gap-4">
          {scope.page > 0 && (
            <Link
              className={textLink}
              href={adminHref({
                ...scope,
                page: Math.min(last, scope.page - 1),
              })}
            >
              Назад
            </Link>
          )}
          {scope.page < last && (
            <Link
              className={textLink}
              href={adminHref({ ...scope, page: scope.page + 1 })}
            >
              Далее
            </Link>
          )}
        </div>
      </nav>
    </section>
  );
}

function SectionTable({
  title,
  fields,
  value,
}: {
  title: string;
  fields: Field[];
  value: unknown;
}) {
  return (
    <section className={panel}>
      <h2 className="px-4 py-3 text-title font-extrabold">{title}</h2>
      <DataTable
        name={title}
        fields={fields}
        data={rows(value)}
      />
    </section>
  );
}

function DetailActions({ section, item }: { section: Directory; item: Row }) {
  const id = text(item.id);
  if (section === "applications" && item.status === "PENDING")
    return (
      <>
        {item.applicant_id != null && (
          <ConfirmAction
            section={section}
            id={id}
            operation="approve"
            label={operations.applications.approve}
          />
        )}
        <ConfirmAction
          section={section}
          id={id}
          operation="reject"
          label={operations.applications.reject}
        />
      </>
    );
  if (
    section === "restaurants" ||
    (section === "users" && item.role !== "ADMIN")
  ) {
    const operation = item.status === "SUSPENDED" ? "restore" : "suspend";
    return (
      <ConfirmAction
        section={section}
        id={id}
        operation={operation}
        label={operations[section][operation]}
      />
    );
  }
  if (section === "reservations") {
    const operation =
      item.dispute_status === "OPEN" ? "RESOLVE_DISPUTE" : "OPEN_DISPUTE";
    return (
      <>
        <ConfirmAction
          section={section}
          id={id}
          operation="COMMENT"
          label={operations.reservations.COMMENT}
        />
        <ConfirmAction
          section={section}
          id={id}
          operation={operation}
          label={operations.reservations[operation]}
        />
      </>
    );
  }
  return null;
}

export function DirectoryDetail({
  section,
  scope,
  item,
}: {
  section: Directory;
  scope: Scope;
  item: Row;
}) {
  const title =
    text(item.venue ?? item.name ?? item.subject ?? item.title) ||
    labels[text(item.action)];
  return (
    <div className="grid gap-4">
      <Link
        href={adminHref({ ...scope, id: "" })}
        className={textLink}
      >
        <ArrowLeft
          aria-hidden
          size={16}
        />{" "}
        К списку
      </Link>
      <section className={panel + " p-4 sm:p-5"}>
        <h2 className="text-title font-extrabold wrap-anywhere">{title}</h2>
        <dl className="mt-4 grid gap-4 text-label sm:grid-cols-2 xl:grid-cols-3">
          {detailFields[section].map((field) => (
            <div
              key={field}
              className="min-w-0"
            >
              <dt className="text-meta font-semibold text-muted-readable">
                {columns[field]}
              </dt>
              <dd className="mt-1 wrap-anywhere">
                <Value
                  field={field}
                  value={item[field]}
                />
              </dd>
            </div>
          ))}
        </dl>
        <div
          className={
            styles.actions + " flex flex-wrap gap-3 gap-y-2 empty:hidden"
          }
        >
          <DetailActions
            section={section}
            item={item}
          />
        </div>
      </section>
      {section === "restaurants" && (
        <>
          <SectionTable
            title="Команда"
            fields={["subject", "role"]}
            value={item.members}
          />
          <SectionTable
            title="Точки"
            fields={["name", "district", "address"]}
            value={item.locations}
          />
          <SectionTable
            title="Активные предложения · до 20"
            fields={["title", "quantity_left", "ends_at"]}
            value={item.active_offers}
          />
          <SectionTable
            title="Активные брони · до 20"
            fields={["id", "title", "quantity", "created_at"]}
            value={item.active_reservations}
          />
          <Link
            className={textLink}
            href={adminHref({
              section: "reservations",
              restaurantId: text(item.id),
            })}
          >
            Все брони заведения
          </Link>
        </>
      )}
      {section === "users" && (
        <>
          <SectionTable
            title="Заведения"
            fields={["name", "role"]}
            value={item.memberships}
          />
          <Link
            className={textLink}
            href={adminHref({
              section: "reservations",
              customerId: text(item.subject),
            })}
          >
            Бронирования пользователя
          </Link>
        </>
      )}
      {section === "reservations" && (
        <section className={panel + " p-4"}>
          <h2 className="text-title font-extrabold">История статусов</h2>
          <ol className="mt-3 grid gap-2 text-label">
            {(
              [
                "created_at",
                "cancelled_at",
                "picked_up_at",
                "expired_at",
                "no_show_at",
              ] as const
            )
              .filter((field) => item[field] != null)
              .map((field) => (
                <li key={field}>
                  {columns[field]} ·{" "}
                  <Value
                    field={field}
                    value={item[field]}
                  />
                </li>
              ))}
          </ol>
        </section>
      )}
      {section !== "audit" && (
        <SectionTable
          title="Последние действия"
          fields={["action", "actor_id", "occurred_at", "reason"]}
          value={item.history}
        />
      )}
    </div>
  );
}

const metrics = {
  users: "Пользователи DamTap",
  restaurants: "Активные заведения",
  applications: "Заявки на рассмотрении",
  offers: "Активные предложения",
  reserved: "Порции в активных бронях",
  picked_up: "Выданные порции",
  cancelled: "Отменённые брони",
  expired: "Просроченные брони",
  no_show: "Невыданные брони",
};

export function Overview({ data }: { data: Row }) {
  const totals = row(data.metrics);
  const days = rows(data.daily);
  const today = Date.parse(text(data.today));
  const counts = new Map(days.map((day) => [text(day.day), Number(day.count)]));
  const series = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(today - (13 - index) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return { date, count: counts.get(date) ?? 0 };
  });
  const max = Math.max(1, ...series.map(({ count }) => count));
  return (
    <div className="grid gap-5">
      <dl className="grid grid-cols-2 overflow-hidden rounded-card border border-border bg-surface sm:grid-cols-3">
        {Object.entries(metrics).map(([key, label]) => (
          <div
            key={key}
            className="grid content-start gap-1 border-r border-b border-border px-4 py-3 md:px-5"
          >
            <dt className="text-meta font-semibold text-muted-readable">
              {label}
            </dt>
            <dd className="text-price font-extrabold tabular-nums">
              {text(totals[key])}
            </dd>
          </div>
        ))}
      </dl>
      <section className={panel + " p-4 sm:p-5"}>
        <h2 className="text-title font-extrabold">Бронирования по дням</h2>
        <p className="text-meta text-muted-readable">
          Последние 14 дней · время Астаны
        </p>
        <ol
          className={styles.daySeries + " mt-4 grid gap-2"}
          aria-label="Количество созданных броней по дням"
        >
          {series.map(({ date, count }) => (
            <li
              key={date}
              className="grid justify-items-center gap-1 text-meta tabular-nums"
            >
              <span className="font-bold">{count}</span>
              <div
                aria-hidden
                className="flex h-14 w-full items-end border-b border-border px-1"
              >
                <div
                  className="w-full rounded-t-small bg-primary"
                  style={{ height: (count / max) * 100 + "%" }}
                />
              </div>
              <time
                className="text-muted-readable"
                dateTime={date}
              >
                {date.slice(8)}.{date.slice(5, 7)}
              </time>
            </li>
          ))}
        </ol>
      </section>
      <section className={panel}>
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
          <h2 className="text-title font-extrabold">Последние действия</h2>
          <Link
            href={adminHref({ section: "audit" })}
            className={textLink}
          >
            Весь журнал
          </Link>
        </header>
        <DataTable
          name="Последние действия"
          fields={listing.audit}
          data={rows(data.events)}
          link={(id) => adminHref({ section: "audit", id })}
        />
      </section>
    </div>
  );
}
