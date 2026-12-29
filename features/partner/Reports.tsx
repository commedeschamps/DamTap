import { DatePicker } from "@/components/ui/DateTimePicker";
import Form from "next/form";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, CalendarDays } from "lucide-react";
import { buttonClass, textLink } from "@/components/ui/actions";
import { Empty, Hidden, label, Pager, panel, Panel, Table } from "./Dashboard";
import type { Day, Location, Metrics, Page, Reservation } from "./contract";
import {
  formatNumber,
  fullDate,
  isDate,
  href,
  money,
  percent,
  pickupDate,
  shortDate,
  type Scope,
} from "./model";
import styles from "./Dashboard.module.css";

export function Range({
  scope,
  from,
  through,
}: {
  scope: Scope;
  from: string;
  through: string;
}) {
  return (
    <Form
      action="/partner"
      prefetch={false}
      className={
        panel +
        " grid grid-cols-2 items-end gap-3 px-4 py-3 sm:flex sm:flex-wrap sm:px-5"
      }
    >
      <Hidden
        scope={scope}
        omit={["from", "through"]}
      />
      <div className={label + " min-w-0"}>
        <span className="flex items-center gap-1.5">
          <CalendarDays
            size={15}
            aria-hidden
          />{" "}
          С даты
        </span>
        <DatePicker
          label="С даты"
          name="from"
          key={from}
          defaultValue={from}
          required
        />
      </div>
      <div className={label + " min-w-0"}>
        По дату включительно
        <DatePicker
          label="По дату включительно"
          name="through"
          key={through}
          defaultValue={through}
          required
        />
      </div>
      <button
        className={buttonClass("outline", "justify-self-start px-4")}
        type="submit"
      >
        Показать
      </button>
      {isDate(from) && isDate(through) && (
        <p className="self-center text-meta text-muted-readable">
          <time dateTime={from}>{fullDate(from)}</time>
          {" — "}
          <time dateTime={through}>{fullDate(through)}</time>
          <span className="block">Время Астаны</span>
        </p>
      )}
    </Form>
  );
}

export function KPIs({ metrics }: { metrics: Metrics }) {
  const values = [
    ["Бронирования", formatNumber(metrics.reservations)],
    ["Забронировано порций", formatNumber(metrics.reserved)],
    ["Выдано порций", formatNumber(metrics.fulfilled)],
    ["Стоимость выданного", money(metrics.gross)],
  ];
  return (
    <section
      className="min-w-0"
      aria-label="Показатели за период"
    >
      <h2 className="mb-2 text-title font-extrabold">Показатели за период</h2>
      <dl className={panel + " grid grid-cols-2 divide-border lg:grid-cols-4"}>
        {values.map(([key, value], index) => (
          <div
            key={key}
            className={[
              "flex min-w-0 flex-col justify-between gap-1 px-3 py-3 sm:px-5 sm:py-4",
              index % 2 ? "border-l border-border" : "",
              index >= 2 ? "border-t border-border lg:border-t-0" : "",
              index === 2 ? "lg:border-l lg:border-border" : "",
            ].join(" ")}
          >
            <dt className="text-meta font-bold text-muted-readable">{key}</dt>
            <dd className="text-price leading-tight font-extrabold break-words text-primary-dark tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Rates({ metrics }: { metrics: Metrics }) {
  return (
    <Panel title="Исходы бронирований">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 pb-4 text-label sm:grid-cols-5 sm:px-5">
        {[
          ["В ожидании", metrics.active],
          ["Выдано", metrics.pickedUp],
          ["Отменено", metrics.cancelled],
          ["Истекло", metrics.expired],
          ["Неявка", metrics.noShow],
        ].map(([key, value]) => (
          <div key={key}>
            <dt className="text-muted-readable">{key}</dt>
            <dd className="font-extrabold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-3 border-t border-border px-4 py-4 sm:px-5">
        <dl className="grid grid-cols-2 gap-3 text-label sm:grid-cols-3">
          {[
            ["Доля выдач", metrics.pickupRate],
            ["Доля отмен", metrics.cancellationRate],
            ["Доля неявок", metrics.noShowRate],
          ].map(([key, value]) => (
            <div key={key}>
              <dt className="text-muted-readable">{key}</dt>
              <dd className="font-extrabold">
                {percent.format(Number(value))}
              </dd>
            </div>
          ))}
        </dl>
        <details className="text-meta text-muted-readable">
          <summary className="flex min-h-control cursor-pointer items-center font-bold text-primary-dark">
            Как считаются показатели
          </summary>
          <p>
            Доля отмен — от всех броней. Доли выдач и неявок — от выданных,
            истёкших и отмеченных как неявка броней. Стоимость выданного
            рассчитана по ценам при бронировании. Оплата в отчёте не
            учитывается.
          </p>
        </details>
      </div>
    </Panel>
  );
}

function bar(
  height: number,
  max: number,
): CSSProperties & { "--chart-height": string } {
  return { "--chart-height": (100 * height) / max + "%" };
}

export function Chart({ days }: { days: Day[] }) {
  const max = Math.max(1, ...days.map((day) => day.reserved));
  const points = max <= 4 ? 1 : Math.ceil(max / 4);
  const gridMax = max <= 4 ? max : points * 4;
  const levels = max <= 4 ? max : 4;
  const active = days.some((day) => day.reservations);
  const columns: CSSProperties & { "--chart-columns": number } = {
    "--chart-columns": days.length,
  };
  return (
    <Panel
      title="Порции по дням"
      subtitle="По дате создания бронирования"
    >
      {active ? (
        <div className="px-4 pb-4 sm:px-5">
          <div
            className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-meta font-bold text-muted-readable"
            aria-hidden="true"
          >
            <span className="flex items-center gap-2">
              <i className="size-3 rounded-none border border-primary bg-sky-soft" />{" "}
              Забронировано
            </span>
            <span className="flex items-center gap-2">
              <i className="size-3 rounded-none bg-primary" /> Выдано
            </span>
          </div>
          <div
            className="flex gap-2"
            aria-hidden="true"
          >
            <div className="flex h-36 flex-col justify-between text-right text-caption leading-none text-muted-readable tabular-nums">
              {Array.from({ length: levels + 1 }, (_, index) => (
                <span key={index}>
                  {formatNumber(gridMax - points * index)}
                </span>
              ))}
            </div>
            <div
              tabIndex={-1}
              className="flex-1 overflow-x-auto"
            >
              <div
                className={styles.graph}
                style={columns}
              >
                {days.map((day, index) => (
                  <div
                    key={day.date}
                    className="relative flex min-w-0 flex-col"
                  >
                    <div className="relative isolate flex h-36 items-end justify-center gap-px px-[12%]">
                      <div className="pointer-events-none absolute inset-0 -z-10 flex flex-col justify-between">
                        {Array.from({ length: levels + 1 }, (_, line) => (
                          <span
                            key={line}
                            className="border-t border-border"
                          />
                        ))}
                      </div>
                      <span
                        className={
                          styles.chartBar +
                          " w-1/2 max-w-4 border-x border-primary/45 bg-sky-soft"
                        }
                        style={bar(day.reserved, gridMax)}
                      />
                      <span
                        className={
                          styles.chartBar + " w-1/2 max-w-4 bg-primary"
                        }
                        style={bar(day.fulfilled, gridMax)}
                      />
                    </div>
                    <span
                      className={
                        "mt-1 block h-5 text-caption whitespace-nowrap text-muted-readable " +
                        (index === days.length - 1 ? "self-end" : "self-start")
                      }
                    >
                      {(index === 0 ||
                        index === Math.floor((days.length - 1) / 2) ||
                        index === days.length - 1) &&
                        shortDate(day.date)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <Empty>В этом периоде ещё нет бронирований.</Empty>
      )}
      <details className="border-t border-border">
        <summary className="flex min-h-control cursor-pointer items-center px-4 text-label font-bold text-primary-dark sm:px-5">
          Показать значения по дням
        </summary>
        <Table
          name="Показатели по дням"
          columns={[
            "День",
            "Брони",
            "Порции",
            "Выдано",
            "Стоимость",
            "Выдачи",
            "Отмены",
            "Неявки",
          ]}
        >
          {days.map((day) => (
            <tr key={day.date}>
              <td className="whitespace-nowrap">
                <time dateTime={day.date}>{shortDate(day.date)}</time>
              </td>
              <td>{day.reservations}</td>
              <td>{day.reserved}</td>
              <td>{day.fulfilled}</td>
              <td className="whitespace-nowrap">{money(day.gross)}</td>
              <td>{percent.format(day.pickupRate)}</td>
              <td>{percent.format(day.cancellationRate)}</td>
              <td>{percent.format(day.noShowRate)}</td>
            </tr>
          ))}
        </Table>
      </details>
    </Panel>
  );
}

export function PickupQueue({
  scope,
  reservations,
  locations,
}: {
  scope: Scope;
  reservations: Reservation[];
  locations: Location[];
}) {
  const names = new Map(locations.map((item) => [item.id, item.name]));
  const orders = href(scope, {
    tab: "reservations",
    status: "ACTIVE",
    page: undefined,
    op: undefined,
    id: undefined,
  });
  return (
    <Panel
      title="Ближайшие выдачи"
      action={
        <Link
          href={orders}
          className={textLink}
        >
          К броням{" "}
          <ArrowRight
            size={16}
            aria-hidden
          />
        </Link>
      }
    >
      {reservations.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {reservations.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap justify-between gap-2 px-4 py-3 sm:px-5"
            >
              <div>
                <p className="text-label font-extrabold">{item.title}</p>
                <p className="text-meta text-muted-readable">
                  {names.get(item.locationId)}
                </p>
                <time
                  className="text-meta text-muted-readable"
                  dateTime={item.startsAt}
                >
                  {pickupDate(item.startsAt)}
                </time>
                <span className="text-meta text-muted-readable"> — </span>
                <time
                  className="text-meta text-muted-readable"
                  dateTime={item.endsAt}
                >
                  {pickupDate(item.endsAt)}
                </time>
              </div>
              <span className="text-label font-bold tabular-nums">
                {item.quantity} порц.
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Предстоящих выдач нет.</Empty>
      )}
    </Panel>
  );
}

export function Ranking({
  scope,
  data,
  locations,
  byLocation = false,
}: {
  scope: Scope;
  data: Page<{
    id: string;
    name: string;
    metrics: Metrics;
    locationId?: string;
  }>;
  locations: Location[];
  byLocation?: boolean;
}) {
  const names = new Map(locations.map((item) => [item.id, item.name]));
  const title = byLocation ? "По точкам" : "Лучшие предложения";
  return (
    <Panel title={title}>
      {data.items.length ? (
        <Table
          name={title}
          columns={[
            byLocation ? "Точка" : "Предложение",
            "Брони",
            "Выдано порций",
            "Стоимость",
          ]}
        >
          {data.items.map(({ id, name, metrics, locationId }) => (
            <tr key={id}>
              <td className="min-w-34">
                <p className="font-bold">{name}</p>
                {locationId && (
                  <p className="text-meta text-muted-readable">
                    {names.get(locationId)}
                  </p>
                )}
              </td>
              <td>{metrics.reservations}</td>
              <td>{metrics.fulfilled}</td>
              <td className="whitespace-nowrap">{money(metrics.gross)}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty>В отчёте пока нет записей.</Empty>
      )}
      <Pager
        scope={scope}
        {...data}
        name={byLocation ? "locationsPage" : "page"}
      />
    </Panel>
  );
}
