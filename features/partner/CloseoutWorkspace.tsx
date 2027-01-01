import Form from "next/form";
import Link from "next/link";
import { DatePicker } from "@/components/ui/DateTimePicker";
import { textLink } from "@/components/ui/actions";
import {
  compactButton,
  Empty,
  fieldClass,
  Hidden,
  label,
  Panel,
  Status,
} from "./Dashboard";
import MutationForm from "./MutationForm";
import {
  closeoutGaps,
  type Closeout,
  type CloseoutOffer,
  type Location,
  type Restaurant,
} from "./contract";
import {
  formatNumber,
  fullDate,
  href,
  money,
  pickupDate,
  type Scope,
} from "./model";

const body = "px-4 pb-4 sm:px-5";
const pendingGaps = new Set(["OPEN_WINDOW", "ACTIVE_ORDERS"]);

function Stat({ name, value }: { name: string; value: string | number }) {
  return (
    <div className="min-w-0">
      <dt className="text-meta leading-snug text-muted-readable">{name}</dt>
      <dd className="mt-1 font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function DateFilter({ data, scope }: { data: Closeout; scope: Scope }) {
  return (
    <Form
      action="/partner"
      prefetch={false}
      className="flex flex-wrap items-end gap-2"
    >
      <Hidden
        scope={scope}
        omit={["day", "location"]}
      />
      <div className={label}>
        Дата выдачи · Астана
        <DatePicker
          key={data.day}
          label="Дата выдачи · Астана"
          name="day"
          defaultValue={data.day}
          required
        />
      </div>
      <button className={compactButton}>Показать день</button>
    </Form>
  );
}

function Summary({ data }: { data: Closeout }) {
  const { orders, offers } = data;
  const totals = offers.reduce(
    (sum, item) => {
      if (item.count) {
        sum.count++;
        sum.remaining += item.count.remaining;
        sum.donated += item.count.donated;
        sum.discarded += item.count.discarded;
      }
      return sum;
    },
    { count: 0, remaining: 0, donated: 0, discarded: 0 },
  );
  return (
    <Panel
      title={fullDate(data.day)}
      subtitle="Все точки заведения"
      action={
        <Status
          text={data.closed ? "День закрыт" : "День открыт"}
          tone={data.closed ? "success" : "neutral"}
        />
      }
    >
      <div className={body + " grid gap-3"}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 xl:grid-cols-4">
          <Stat
            name="Сумма бронирований"
            value={money(orders.snapshot)}
          />
          <Stat
            name="Фактически получено"
            value={
              orders.pickedUp > orders.missingPayments
                ? money(orders.recorded)
                : "—"
            }
          />
          <Stat
            name="Выдачи без записи оплаты"
            value={orders.missingPayments}
          />
          <Stat
            name="Выдано порций"
            value={orders.fulfilled}
          />
          <Stat
            name="Физически осталось"
            value={totals.count ? totals.remaining : "—"}
          />
          <Stat
            name="Передано в дар"
            value={totals.count ? totals.donated : "—"}
          />
          <Stat
            name="Списано"
            value={totals.count ? totals.discarded : "—"}
          />
          <Stat
            name="Предложения со сверкой"
            value={totals.count + " из " + offers.length}
          />
        </dl>
        <p className="border-t border-border pt-3 text-meta text-muted-readable">
          Брони · выдано {orders.pickedUp}, отменено {orders.cancelled}, истекло{" "}
          {orders.expired}, неявки {orders.noShow}, ожидают {orders.active}.
        </p>
      </div>
    </Panel>
  );
}

const canCount = (offer: CloseoutOffer) =>
  offer.gaps.every((gap) => !pendingGaps.has(gap));

function stockValue(value: number | null) {
  return value === null ? "Нет данных" : formatNumber(value);
}

function OfferRows({
  data,
  scope,
  names,
}: {
  data: Closeout;
  scope: Scope;
  names: Map<string, string>;
}) {
  return (
    <Panel title="Сверка по предложениям">
      {data.offers.length === 0 ? (
        <Empty>На эту дату нет предложений с выдачей.</Empty>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {data.offers.map((item) => (
            <li
              key={item.id}
              className="grid gap-2 px-4 py-3 sm:px-5 xl:grid-cols-[1.5fr_2fr_1fr]"
            >
              <div className="min-w-0">
                <p className="font-bold wrap-anywhere">{item.title}</p>
                <p className="text-meta text-muted-readable">
                  {names.get(item.locationId)} · выдача до{" "}
                  {pickupDate(item.endsAt)}
                </p>
                {!data.closed && canCount(item) && (
                  <Link
                    className={textLink}
                    href={href(scope, { op: "reconcile", id: item.id })}
                  >
                    {item.count ? "Исправить сверку" : "Сверить остаток"}
                    <span className="sr-only"> · {item.title}</span>
                  </Link>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat
                  name="Выделено"
                  value={stockValue(item.allocated)}
                />
                <Stat
                  name="Изменение запаса"
                  value={item.adjustment}
                />
                <Stat
                  name="Доступно в системе"
                  value={item.available}
                />
                <Stat
                  name="Выдано порций"
                  value={item.orders.fulfilled}
                />
              </dl>
              <div className="min-w-0 self-center text-meta">
                {item.gaps.length ? (
                  <ul className="space-y-1 text-warning">
                    {item.gaps.map((gap) => (
                      <li key={gap}>{closeoutGaps[gap]}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="font-bold text-success">
                    Сверка завершена
                  </span>
                )}
                {item.count && (
                  <p className="mt-1 text-muted-readable">
                    Осталось {item.count.remaining} · передано{" "}
                    {item.count.donated} · списано {item.count.discarded} ·
                    другое {item.count.other}
                    {item.count.grams !== null && (
                      <> · {formatNumber(item.count.grams)} г</>
                    )}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const quantities = [
  ["remaining", "Физически осталось"],
  ["donated", "Передано в дар"],
  ["discarded", "Списано"],
  ["other", "Другое"],
  ["grams", "Вес списанного, г (если измерен)"],
] as const;

function CountForm({
  data,
  item,
  scope,
}: {
  data: Closeout;
  item: CloseoutOffer;
  scope: Scope;
}) {
  const expected =
    item.capacity === null ? null : item.capacity - item.orders.fulfilled;
  const existing = item.count;
  return (
    <Panel
      title="Сверка остатков"
      subtitle={item.title}
      action={
        <Link
          className={textLink}
          href={href(scope, { op: undefined, id: undefined })}
        >
          Закрыть форму
        </Link>
      }
    >
      <div className={body}>
        <MutationForm
          key={item.id + ":" + (existing?.revision ?? 0)}
          target={{
            op: "reconcile",
            id: item.id,
            scope,
            restaurant: scope.restaurant ?? "",
          }}
          label="Сохранить сверку"
        >
          <input
            type="hidden"
            name="day"
            value={data.day}
          />
          <input
            type="hidden"
            name="revision"
            value={existing?.revision ?? 0}
          />
          <p className="text-label text-muted-readable">
            По учёту к сверке <strong>{stockValue(expected)}</strong>. Каждую
            порцию укажите один раз.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {quantities.map(([key, caption]) => (
              <label
                key={key}
                className={label}
              >
                {caption}
                <input
                  className={fieldClass}
                  name={key}
                  type="number"
                  min={0}
                  max={key === "grams" ? 10_000_000 : 10_000}
                  step={1}
                  required={key !== "grams"}
                  defaultValue={existing?.[key] ?? undefined}
                />
              </label>
            ))}
            <label className={label}>
              Что произошло с порциями в строке «Другое»
              <input
                className={fieldClass}
                name="otherNote"
                maxLength={200}
                defaultValue={existing?.otherNote ?? ""}
              />
            </label>
            {existing && (
              <label className={label + " sm:col-span-2"}>
                Причина исправления
                <input
                  className={fieldClass}
                  name="reason"
                  maxLength={200}
                  required
                />
              </label>
            )}
          </div>
        </MutationForm>
      </div>
    </Panel>
  );
}

function Publications({
  data,
  names,
}: {
  data: Closeout;
  names: Map<string, string>;
}) {
  return (
    <Panel
      title="Опубликовано за день"
      subtitle={data.publications.length + " с датой публикации в системе"}
    >
      {data.publications.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {data.publications.map((item) => (
            <li
              key={item.id}
              className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_2fr] sm:px-5"
            >
              <div>
                <p className="font-bold wrap-anywhere">{item.title}</p>
                <p className="text-meta text-muted-readable">
                  {names.get(item.locationId)}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Stat
                  name="Опубликовано"
                  value={pickupDate(item.publishedAt)}
                />
                <Stat
                  name="Начало выдачи"
                  value={pickupDate(item.start)}
                />
                <Stat
                  name="Выделено порций"
                  value={item.allocated}
                />
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>За эту дату нет публикаций с известным временем.</Empty>
      )}
    </Panel>
  );
}

function CloseDay({
  data,
  scope,
  role,
}: {
  data: Closeout;
  scope: Scope;
  role: Restaurant["role"];
}) {
  return (
    <Panel title="Подтверждение дня">
      <div className={body + " grid gap-3"}>
        {data.closed && role !== "OWNER" ? (
          <p className="text-label text-muted-readable">
            Повторно открыть день может владелец заведения.
          </p>
        ) : !data.closed && !data.ready ? (
          <p className="text-label text-muted-readable">
            {data.offers.length
              ? "Для закрытия завершите выдачу, запишите оплату и устраните расхождения по остаткам."
              : "Закрытие доступно для дней с предложениями на выдачу."}
          </p>
        ) : (
          <MutationForm
            key={data.day + ":" + data.revision}
            target={{
              op: data.closed ? "reopen-day" : "confirm-day",
              scope,
              restaurant: scope.restaurant ?? "",
            }}
            label={
              data.closed ? "Открыть для исправлений" : "Подтвердить закрытие"
            }
          >
            <input
              type="hidden"
              name="day"
              value={data.day}
            />
            <input
              type="hidden"
              name="revision"
              value={data.revision}
            />
            {data.closed ? (
              <label className={label + " max-w-lg"}>
                Причина повторного открытия
                <input
                  className={fieldClass}
                  name="reason"
                  required
                  maxLength={200}
                />
              </label>
            ) : (
              <label className="flex items-start gap-2 text-label">
                <input
                  type="checkbox"
                  name="confirmed"
                  className="mt-0.5 accent-primary"
                  required
                />
                Оплата и остатки сверены.
              </label>
            )}
          </MutationForm>
        )}
        {data.history.length > 0 && (
          <details className="border-t border-border pt-3 text-label">
            <summary className="cursor-pointer font-bold">
              История закрытия
            </summary>
            <ol className="mt-2 grid gap-2">
              {data.history.map((event) => (
                <li
                  key={event.revision}
                  className="wrap-anywhere"
                >
                  <time dateTime={event.recordedAt}>
                    {pickupDate(event.recordedAt)}
                  </time>
                  {" · "}
                  {event.closed ? "День закрыт" : "День открыт повторно"}
                  {event.reason && (
                    <p className="text-muted-readable">{event.reason}</p>
                  )}
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </Panel>
  );
}

export default function CloseoutWorkspace({
  data,
  scope,
  role,
  locations,
}: {
  data: Closeout;
  scope: Scope;
  role: Restaurant["role"];
  locations: Location[];
}) {
  const names = new Map(locations.map((site) => [site.id, site.name]));
  const selected =
    scope.op === "reconcile" && !data.closed
      ? data.offers.find((offer) => offer.id === scope.id && canCount(offer))
      : undefined;
  return (
    <>
      <DateFilter
        data={data}
        scope={scope}
      />
      <Summary data={data} />
      {selected && (
        <CountForm
          data={data}
          item={selected}
          scope={scope}
        />
      )}
      <OfferRows
        data={data}
        scope={scope}
        names={names}
      />
      <CloseDay
        data={data}
        scope={scope}
        role={role}
      />
      <Publications
        data={data}
        names={names}
      />
    </>
  );
}
