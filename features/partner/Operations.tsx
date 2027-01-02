import { randomUUID } from "node:crypto";
import { DateTimePicker, TimePicker } from "@/components/ui/DateTimePicker";
import Select from "@/components/ui/Select";
import Image from "next/image";
import Form from "next/form";
import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonClass, textLink } from "@/components/ui/actions";
import { offerPhotoId, partnerPhotoPath } from "@/features/offers/model/images";
import OfferPhotoField from "./OfferPhotoField";
import {
  Empty,
  fieldClass,
  Hidden,
  label,
  Pager,
  Panel,
  Status,
  Table,
} from "./Dashboard";
import MutationForm from "./MutationForm";
import type { Mutation } from "./actions";
import type {
  Location,
  Offer,
  Page,
  PaymentRevision,
  PriceHistoryEntry,
  Reservation,
  Restaurant,
  member,
} from "./contract";
import {
  href,
  money,
  offerStatuses,
  pickupDate,
  pricingPriorities,
  pricingStrategies,
  roles,
  statuses,
  toLocalInput,
  type Scope,
} from "./model";

const categories = {
  ready: "Готовые блюда",
  bakery: "Выпечка",
  fruits: "Овощи и фрукты",
  dairy: "Молочные продукты",
  meat: "Мясо и рыба",
  groceries: "Бакалея",
  drinks: "Напитки",
};
const formGrid = "grid gap-3 sm:grid-cols-2";
const formBody = "px-4 pb-5 sm:px-5";
const textareaClass = fieldClass + " h-auto min-h-24 py-2.5";

function Input({
  caption,
  ...props
}: React.ComponentProps<"input"> & { caption: string }) {
  return (
    <label className={label}>
      {caption}
      <input
        {...props}
        className={fieldClass}
      />
    </label>
  );
}
function Price({
  name,
  caption,
  value,
  required = true,
}: {
  name: string;
  caption: string;
  value?: number;
  required?: boolean;
}) {
  return (
    <Input
      caption={caption}
      name={name}
      type="number"
      min={1}
      max={1_000_000}
      step={1}
      required={required}
      defaultValue={value}
    />
  );
}
function Mode({ value }: { value?: Offer["pricingMode"] }) {
  return (
    <div className={label}>
      Режим цены
      <Select
        name="mode"
        defaultValue={value ?? "STATIC"}
        label="Режим цены"
        className="w-full"
        options={[
          { value: "STATIC", label: "Фиксированная" },
          { value: "DYNAMIC", label: "Динамическая" },
        ]}
      />
    </div>
  );
}
function Priority({ value }: { value?: Offer["pricingPriority"] }) {
  return (
    <div className={label}>
      Приоритет уценки
      <Select
        name="priority"
        defaultValue={value ?? "BALANCED"}
        label="Приоритет уценки"
        className="w-full"
        options={[
          { value: "BALANCED", label: pricingPriorities.BALANCED },
          {
            value: "WASTE_REDUCTION",
            label: pricingPriorities.WASTE_REDUCTION,
          },
          {
            value: "REVENUE_RECOVERY",
            label: pricingPriorities.REVENUE_RECOVERY,
          },
        ]}
      />
    </div>
  );
}

function target(scope: Scope, op: Mutation["op"], id?: string): Mutation {
  return { op, id, scope, restaurant: scope.restaurant ?? "" };
}

function close(scope: Scope) {
  return href(scope, { op: undefined, id: undefined });
}

function Close({ scope }: { scope: Scope }) {
  return (
    <Link
      href={close(scope)}
      className={textLink}
    >
      Закрыть
    </Link>
  );
}

function Draft({
  scope,
  locations,
  offer,
}: {
  scope: Scope;
  locations: Location[];
  offer?: Offer;
}) {
  const id = offer?.locationId ?? scope.location ?? locations[0]?.id;
  return (
    <Panel
      title={offer ? "Редактирование черновика" : "Новое предложение"}
      action={<Close scope={scope} />}
    >
      <div className={formBody}>
        {locations.length ? (
          <MutationForm
            key={offer?.id ?? "new"}
            target={target(scope, offer ? "edit" : "create", offer?.id)}
            label={offer ? "Сохранить изменения" : "Создать черновик"}
          >
            <div className={formGrid}>
              <Input
                caption="Название"
                name="title"
                maxLength={160}
                defaultValue={offer?.title}
                required
              />
              <div className={label}>
                Точка выдачи
                <Select
                  name="locationId"
                  defaultValue={id}
                  required
                  label="Точка выдачи"
                  className="w-full"
                  options={locations.map(({ id, name }) => ({
                    value: id,
                    label: name,
                  }))}
                />
              </div>
              <div className={label}>
                Категория
                <Select
                  name="category"
                  defaultValue={offer?.category ?? "ready"}
                  required
                  label="Категория"
                  className="w-full"
                  options={Object.entries(categories).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </div>
              <OfferPhotoField
                restaurant={scope.restaurant ?? ""}
                current={offer?.image}
                allowStatic
              />
              <Price
                name="price"
                caption="Базовая цена, ₸"
                value={offer?.basePrice}
              />
              <Price
                name="oldPrice"
                caption="Обычная цена, ₸"
                value={offer?.oldPrice}
              />
              <Price
                name="minimumPrice"
                caption="Минимальная цена, ₸"
                value={offer?.minimumPrice}
                required={false}
              />
              <Mode value={offer?.pricingMode} />
              <Priority value={offer?.pricingPriority} />
              <Input
                caption="Количество порций"
                name="quantity"
                type="number"
                min={0}
                max={10000}
                step={1}
                defaultValue={offer?.quantity}
                required
              />
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-label font-extrabold">
                Окно выдачи по времени Астаны
              </legend>
              <div className={formGrid}>
                <div className={label}>
                  <span>Начало</span>
                  <DateTimePicker
                    label="Начало"
                    name="start"
                    defaultValue={offer && toLocalInput(offer.startsAt)}
                    required
                  />
                </div>
                <div className={label}>
                  <span>Конец</span>
                  <DateTimePicker
                    label="Конец"
                    name="end"
                    defaultValue={offer && toLocalInput(offer.endsAt)}
                    required
                  />
                </div>
                <Input
                  caption="Безопасно до (необязательно)"
                  name="safeUntil"
                  type="datetime-local"
                  step={1}
                  defaultValue={
                    offer?.safeUntil ? toLocalInput(offer.safeUntil) : undefined
                  }
                />
              </div>
            </fieldset>
            <div className={formGrid}>
              <label className={label}>
                Инструкция по выдаче
                <textarea
                  className={textareaClass}
                  name="instructions"
                  defaultValue={offer?.instructions}
                  maxLength={1000}
                  required
                />
              </label>
              <label className={label}>
                Аллергены, по одному на строку
                <textarea
                  className={textareaClass}
                  name="allergens"
                  defaultValue={offer?.allergens.join("\n")}
                  maxLength={1640}
                />
              </label>
            </div>
          </MutationForm>
        ) : (
          <p className="text-label text-muted-readable">
            Сначала добавьте точку выдачи в настройках заведения.
          </p>
        )}
      </div>
    </Panel>
  );
}

function OfferChange({ scope, offer }: { scope: Scope; offer: Offer }) {
  if (scope.op === "photo") {
    return (
      <Panel
        title="Замена фото"
        subtitle={offer.title}
        action={<Close scope={scope} />}
      >
        <div className={formBody}>
          <MutationForm
            target={target(scope, "photo", offer.id)}
            label="Сохранить фото"
          >
            <OfferPhotoField
              restaurant={scope.restaurant ?? ""}
              current={offer.image}
            />
          </MutationForm>
        </div>
      </Panel>
    );
  }
  const op = scope.op;
  if (op === "publish" || op === "withdraw") {
    const publish = op === "publish";
    return (
      <Panel
        title={publish ? "Опубликовать предложение" : "Снять предложение"}
        subtitle={offer.title}
        action={<Close scope={scope} />}
      >
        <div className={formBody}>
          <MutationForm
            key={op + offer.id}
            target={target(scope, op, offer.id)}
            label={publish ? "Опубликовать" : "Подтвердить снятие"}
          >
            <p className="text-label text-muted-readable">
              {publish
                ? "После публикации покупатели смогут бронировать порции."
                : "Новые бронирования закроются. Действующие брони сохранятся, повторная публикация будет недоступна."}
            </p>
          </MutationForm>
        </div>
      </Panel>
    );
  }
  if (op !== "stock" && op !== "pricing") return null;
  return (
    <Panel
      title={op === "stock" ? "Изменить остаток" : "Изменить цену"}
      subtitle={offer.title}
      action={<Close scope={scope} />}
    >
      <div className={formBody}>
        <MutationForm
          key={op + offer.id}
          target={target(scope, op, offer.id)}
          label="Сохранить изменения"
        >
          {op === "stock" ? (
            <div className="max-w-sm">
              <Input
                caption="Добавить или убрать порции"
                name="adjustment"
                type="number"
                min={-10000}
                max={10000}
                step={1}
                required
              />
              <div className="mt-3">
                <Input
                  caption="Причина изменения (по желанию)"
                  name="reason"
                  maxLength={200}
                />
              </div>
              <p className="mt-2 text-meta text-muted-readable">
                Свободно сейчас: {offer.quantity}. Для уменьшения укажите число
                со знаком минус.
              </p>
            </div>
          ) : (
            <div className={formGrid}>
              <Price
                name="price"
                caption="Базовая цена, ₸"
                value={offer.basePrice}
              />
              <Price
                name="minimumPrice"
                caption="Минимальная цена, ₸"
                value={offer.minimumPrice}
              />
              <Mode value={offer.pricingMode} />
              <Priority value={offer.pricingPriority} />
              <Input
                caption="Причина изменения"
                name="reason"
                maxLength={200}
                required
              />
            </div>
          )}
        </MutationForm>
      </div>
    </Panel>
  );
}

function offerActions(offer: Offer): [string, string][] {
  if (offer.status === "DRAFT")
    return [
      ["edit", "Редактировать"],
      ["publish", "Опубликовать"],
      ["history", "История цен"],
    ];
  if (offer.status === "PUBLISHED" || offer.status === "SOLD_OUT") {
    return [
      ["photo", "Заменить фото"],
      ["stock", "Остаток"],
      ["pricing", "Цена"],
      ["withdraw", "Снять"],
      ["history", "История цен"],
    ];
  }
  return [["history", "История цен"]];
}

function PriceHistoryPanel({
  scope,
  offer,
  history,
}: {
  scope: Scope;
  offer: Offer;
  history: Page<PriceHistoryEntry>;
}) {
  return (
    <Panel
      title="История цен"
      subtitle={offer.title}
      action={<Close scope={scope} />}
    >
      {history.items.length ? (
        <Table
          name="История цен"
          columns={[
            "Дата",
            "Базовая цена",
            "Мин. цена",
            "Стратегия",
            "Причина",
          ]}
        >
          {history.items.map((entry) => (
            <tr key={entry.id}>
              <td className="whitespace-nowrap">
                <time dateTime={entry.recordedAt}>
                  {pickupDate(entry.recordedAt)}
                </time>
              </td>
              <td className="whitespace-nowrap tabular-nums">
                {money(entry.previousPrice)} → {money(entry.newPrice)}
              </td>
              <td className="whitespace-nowrap tabular-nums">
                {money(entry.previousMinimumPrice)} →{" "}
                {money(entry.newMinimumPrice)}
              </td>
              <td>{pricingStrategies[entry.strategy] ?? entry.strategy}</td>
              <td>{entry.reason}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty>Изменений цены по этому предложению пока нет.</Empty>
      )}
    </Panel>
  );
}

export function Offers({
  scope,
  data,
  locations,
  priceHistory,
}: {
  scope: Scope;
  data: Page<Offer>;
  locations: Location[];
  priceHistory?: Page<PriceHistoryEntry>;
}) {
  const chosen = data.items.find(({ id }) => id === scope.id);
  const validAction =
    chosen && offerActions(chosen).some(([op]) => op === scope.op);
  const locationNames = new Map(locations.map((item) => [item.id, item.name]));
  return (
    <>
      {scope.op === "create" && (
        <Draft
          scope={scope}
          locations={locations}
        />
      )}
      {chosen &&
        validAction &&
        (scope.op === "edit" ? (
          <Draft
            scope={scope}
            offer={chosen}
            locations={locations}
          />
        ) : scope.op === "history" && priceHistory ? (
          <PriceHistoryPanel
            scope={scope}
            offer={chosen}
            history={priceHistory}
          />
        ) : (
          <OfferChange
            scope={scope}
            offer={chosen}
          />
        ))}
      {scope.op && scope.op !== "create" && !validAction && (
        <p
          role="status"
          className="text-label font-semibold text-muted-readable"
        >
          Действие для этого предложения сейчас недоступно.
        </p>
      )}
      <Panel
        title="Список предложений"
        subtitle={data.total + " в выбранных точках"}
        action={
          <Link
            href={href(scope, { op: "create", id: undefined })}
            className={buttonClass()}
          >
            <Plus
              aria-hidden
              size={17}
            />{" "}
            Создать
          </Link>
        }
      >
        {data.items.length ? (
          <Table
            name="Предложения"
            columns={["Предложение", "Статус", "Цена", "Остаток", "Действия"]}
          >
            {data.items.map((offer) => (
              <tr key={offer.id}>
                <td>
                  <div className="flex min-w-40 items-center gap-3">
                    <Image
                      src={
                        offerPhotoId(offer.image)
                          ? partnerPhotoPath(
                              scope.restaurant ?? "",
                              offer.image,
                            )
                          : offer.image
                      }
                      unoptimized={Boolean(offerPhotoId(offer.image))}
                      width={44}
                      height={44}
                      alt=""
                      className="size-11 rounded-small object-cover"
                    />
                    <div>
                      <p className="font-bold">{offer.title}</p>
                      <p className="text-meta text-muted-readable">
                        {locationNames.get(offer.locationId)}
                      </p>
                      {offer.safeUntil && (
                        <p className="text-meta text-muted-readable">
                          Безопасно до{" "}
                          <time dateTime={offer.safeUntil}>
                            {pickupDate(offer.safeUntil)}
                          </time>
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td>
                  <Status
                    text={offerStatuses[offer.status]}
                    tone={offer.status === "PUBLISHED" ? "success" : "neutral"}
                  />
                </td>
                <td className="whitespace-nowrap">
                  <span>{money(offer.price)}</span>
                  {offer.pricingMode === "DYNAMIC" && (
                    <p className="text-meta text-muted-readable">
                      {pricingPriorities[offer.pricingPriority]}
                    </p>
                  )}
                </td>
                <td>{offer.quantity}</td>
                <td>
                  <div className="flex flex-wrap gap-x-3">
                    {offerActions(offer).map(([op, caption]) => (
                      <Link
                        key={op}
                        href={href(scope, { op, id: offer.id })}
                        className={textLink}
                        aria-label={caption + ": " + offer.title}
                      >
                        {caption}
                      </Link>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Предложений в этой выборке пока нет.</Empty>
        )}
        <Pager
          scope={scope}
          {...data}
        />
      </Panel>
    </>
  );
}

function reservationAction(item: Reservation, now: number) {
  if (item.status === "PICKED_UP") return "payment";
  if (item.status === "EXPIRED") return "no-show";
  if (
    item.status === "ACTIVE" &&
    Date.parse(item.startsAt) <= now &&
    now < Date.parse(item.endsAt)
  )
    return "pickup";
  return null;
}

function ReservationChange({
  scope,
  item,
  action,
}: {
  scope: Scope;
  item: Reservation;
  action: "pickup" | "no-show";
}) {
  const pickup = action === "pickup";
  return (
    <Panel
      title={pickup ? "Подтверждение выдачи" : "Подтверждение неявки"}
      subtitle={item.title}
      action={<Close scope={scope} />}
    >
      <div className={formBody}>
        <MutationForm
          key={action + item.id}
          target={target(scope, action, item.id)}
          label={pickup ? "Подтвердить выдачу" : "Отметить неявку"}
        >
          {pickup ? (
            <div className="max-w-sm">
              <Input
                caption="Код покупателя"
                name="code"
                type="password"
                autoComplete="off"
                minLength={22}
                maxLength={22}
                pattern="[A-Za-z0-9_\-]{22}"
                required
              />
            </div>
          ) : (
            <p className="text-label text-muted-readable">
              Отметьте неявку, если покупатель не забрал заказ до конца окна
              выдачи.
            </p>
          )}
        </MutationForm>
      </div>
    </Panel>
  );
}

function PaymentForm({
  scope,
  item,
  history,
}: {
  scope: Scope;
  item: Reservation;
  history?: Page<PaymentRevision>;
}) {
  const correction = item.paidAmount !== null;
  return (
    <Panel
      title="Оплата при получении"
      subtitle={item.title}
      action={<Close scope={scope} />}
    >
      <div className={formBody + " grid gap-4"}>
        <p className="text-label">
          Сумма брони <strong>{money(item.quantity * item.price)}</strong>
        </p>
        <MutationForm
          key={item.id + "-" + item.paymentRevision}
          target={target(scope, "payment", item.id)}
          label={correction ? "Сохранить исправление" : "Записать оплату"}
        >
          <input
            type="hidden"
            name="requestId"
            value={randomUUID()}
          />
          <input
            type="hidden"
            name="revision"
            value={item.paymentRevision}
          />
          <div className={formGrid}>
            <Input
              caption="Получено, ₸"
              name="amount"
              type="number"
              min={0}
              max={3_000_000}
              step={1}
              defaultValue={item.paidAmount ?? undefined}
              required
            />
            <Input
              caption={
                correction ? "Причина исправления" : "Комментарий (по желанию)"
              }
              name="reason"
              maxLength={200}
              required={correction}
            />
          </div>
          {!correction && (
            <p className="text-meta text-muted-readable">
              Укажите 0 ₸, если заказ выдали без оплаты.
            </p>
          )}
        </MutationForm>
        {history && history.items.length > 0 && (
          <details className="border-t border-border pt-3 text-label">
            <summary className="cursor-pointer font-bold">
              История оплаты
            </summary>
            <ol className="mt-2 grid gap-2">
              {history.items.map((entry) => (
                <li
                  key={entry.revision}
                  className="wrap-anywhere"
                >
                  <time dateTime={entry.recordedAt}>
                    {pickupDate(entry.recordedAt)}
                  </time>
                  {" · "}
                  <strong>{money(entry.amount)}</strong>
                  {entry.reason && (
                    <p className="text-muted-readable">{entry.reason}</p>
                  )}
                </li>
              ))}
            </ol>
            {history.total > history.items.length && (
              <p className="mt-2 text-meta text-muted-readable">
                Последние {history.items.length} записей.
              </p>
            )}
          </details>
        )}
      </div>
    </Panel>
  );
}

function reservationActionLabel(
  action: NonNullable<ReturnType<typeof reservationAction>>,
  item: Reservation,
) {
  if (action === "payment")
    return item.paidAmount === null ? "Записать оплату" : "Исправить оплату";
  return action === "pickup" ? "Выдать по коду" : "Неявка";
}

export function Reservations({
  scope,
  data,
  now,
  locations,
  paymentHistory,
}: {
  scope: Scope;
  data: Page<Reservation>;
  now: number;
  locations: Location[];
  paymentHistory?: Page<PaymentRevision>;
}) {
  const names = new Map(
    locations.map((location) => [location.id, location.name]),
  );
  const item = data.items.find(({ id }) => id === scope.id);
  const action = item && reservationAction(item, now);
  return (
    <>
      {item &&
        action &&
        scope.op === action &&
        (action === "payment" ? (
          <PaymentForm
            scope={scope}
            item={item}
            history={paymentHistory}
          />
        ) : (
          <ReservationChange
            scope={scope}
            item={item}
            action={action}
          />
        ))}
      {scope.op && scope.op !== action && (
        <p
          role="status"
          className="text-label font-semibold text-muted-readable"
        >
          Действие для этой брони сейчас недоступно.
        </p>
      )}
      <Panel
        title="Список бронирований"
        subtitle={data.total + " по выбранным условиям"}
      >
        <Form
          action="/partner"
          prefetch={false}
          className="flex flex-wrap items-end gap-2 px-4 pb-4 sm:px-5"
        >
          <Hidden
            scope={scope}
            omit={["status"]}
          />
          <div className={label + " min-w-42 flex-1 sm:flex-none"}>
            Статус
            <Select
              name="status"
              key={scope.status}
              defaultValue={scope.status ?? ""}
              label="Статус"
              className="w-full"
              options={[
                { value: "", label: "Все статусы" },
                ...Object.entries(statuses).map(([value, label]) => ({
                  value,
                  label,
                })),
              ]}
            />
          </div>
          <button
            type="submit"
            className={buttonClass("outline", "px-4")}
          >
            Найти
          </button>
        </Form>
        {data.items.length ? (
          <Table
            name="Бронирования"
            columns={["Заказ", "Выдача", "Сумма брони", "Статус", "Действия"]}
          >
            {data.items.map((item) => {
              const act = reservationAction(item, now);
              return (
                <tr key={item.id}>
                  <td className="min-w-44">
                    <p className="font-bold">{item.title}</p>
                    <p className="text-meta text-muted-readable">
                      {item.id.slice(0, 8)} · {item.quantity} порц.
                    </p>
                    <p className="text-meta text-muted-readable">
                      {names.get(item.locationId)}
                    </p>
                  </td>
                  <td className="min-w-33">
                    <time dateTime={item.startsAt}>
                      {pickupDate(item.startsAt)}
                    </time>
                    <br />
                    <time dateTime={item.endsAt}>
                      {pickupDate(item.endsAt)}
                    </time>
                  </td>
                  <td className="whitespace-nowrap">
                    {money(item.quantity * item.price)}
                    {item.status === "PICKED_UP" && (
                      <p className="text-meta text-muted-readable">
                        {item.paidAmount === null
                          ? "Оплата не записана"
                          : "Получено " + money(item.paidAmount)}
                      </p>
                    )}
                  </td>
                  <td>
                    <Status
                      text={statuses[item.status]}
                      tone={
                        item.status === "PICKED_UP"
                          ? "success"
                          : item.status === "EXPIRED"
                            ? "warm"
                            : "neutral"
                      }
                    />
                  </td>
                  <td>
                    {act && (
                      <Link
                        href={href(scope, { op: act, id: item.id })}
                        className={textLink}
                      >
                        {reservationActionLabel(act, item)}
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <Empty>Бронирований по выбранным условиям нет.</Empty>
        )}
        <Pager
          scope={scope}
          {...data}
        />
      </Panel>
    </>
  );
}

const weekdays = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье",
];

function LocationEditor({
  scope,
  location,
}: {
  scope: Scope;
  location?: Location;
}) {
  return (
    <Panel
      title={location ? "Редактирование точки" : "Новая точка"}
      action={<Close scope={scope} />}
    >
      <div className={formBody}>
        <MutationForm
          key={location?.id ?? "new"}
          target={target(
            scope,
            location ? "edit-location" : "new-location",
            location?.id,
          )}
          label="Сохранить точку"
        >
          <div className={formGrid}>
            <Input
              caption="Название точки"
              name="name"
              maxLength={120}
              defaultValue={location?.name}
              required
            />
            <Input
              caption="Район"
              name="district"
              maxLength={100}
              defaultValue={location?.district}
              required
            />
            <Input
              caption="Адрес"
              name="address"
              maxLength={240}
              defaultValue={location?.address}
              required
            />
          </div>
          <div className={formGrid}>
            <Input
              caption="Широта (необязательно)"
              name="latitude"
              type="number"
              min={-90}
              max={90}
              step="any"
              defaultValue={location?.latitude ?? undefined}
            />
            <Input
              caption="Долгота (необязательно)"
              name="longitude"
              type="number"
              min={-180}
              max={180}
              step="any"
              defaultValue={location?.longitude ?? undefined}
            />
          </div>
          <fieldset className="grid max-w-2xl gap-2">
            <legend className="mb-1 text-label font-extrabold">
              Часы работы по Астане
            </legend>
            <p className="mb-1 text-meta text-muted-readable">
              Пустые поля означают выходной. Добавьте хотя бы один рабочий день.
            </p>
            {weekdays.map((day, index) => {
              const number = index + 1;
              const slot = location?.hours.find((item) => item.day === number);
              return (
                <div
                  key={day}
                  className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[8rem_1fr_1fr]"
                >
                  <p className="col-span-2 py-1 text-label font-bold sm:col-span-1 sm:self-center">
                    {day}
                  </p>
                  <div className={label}>
                    <span>Открытие</span>
                    <TimePicker
                      label={day + ", открытие"}
                      name={"opens" + number}
                      defaultValue={slot?.opensAt}
                    />
                  </div>
                  <div className={label}>
                    <span>Закрытие</span>
                    <TimePicker
                      label={day + ", закрытие"}
                      name={"closes" + number}
                      defaultValue={slot?.closesAt}
                    />
                  </div>
                </div>
              );
            })}
          </fieldset>
        </MutationForm>
      </div>
    </Panel>
  );
}

export function RestaurantSettings({
  restaurant,
  scope,
  locations,
  people,
}: {
  restaurant: Restaurant;
  scope: Scope;
  locations: Location[];
  people?: Page<ReturnType<typeof member>>;
}) {
  const owner = restaurant.role === "OWNER";
  const editing = locations.find(({ id }) => id === scope.id);
  return (
    <>
      {owner &&
        (scope.op === "new-location" ||
          (scope.op === "edit-location" && editing)) && (
          <LocationEditor
            scope={scope}
            location={scope.op === "edit-location" ? editing : undefined}
          />
        )}
      <Panel
        title="Точки выдачи"
        subtitle={restaurant.name}
        action={
          owner ? (
            <Link
              href={href(scope, { op: "new-location", id: undefined })}
              className={buttonClass()}
            >
              <Plus
                size={17}
                aria-hidden
              />{" "}
              Добавить точку
            </Link>
          ) : null
        }
      >
        {locations.length === 0 ? (
          <Empty>У заведения пока нет точек выдачи.</Empty>
        ) : (
          <Table
            name="Точки выдачи"
            columns={[
              "Точка",
              "Адрес",
              "График",
              ...(owner ? ["Действия"] : []),
            ]}
          >
            {locations.map((item) => (
              <tr key={item.id}>
                <td className="min-w-32 font-bold">{item.name}</td>
                <td className="min-w-38">
                  {item.address}
                  <br />
                  <span className="text-meta text-muted-readable">
                    {item.district}
                  </span>
                </td>
                <td className="min-w-48">
                  {item.hours
                    .toSorted((a, b) => a.day - b.day)
                    .map((slot) => (
                      <p key={slot.day}>
                        {weekdays[slot.day - 1]} · {slot.opensAt.slice(0, 5)}–
                        {slot.closesAt.slice(0, 5)}
                      </p>
                    ))}
                </td>
                {owner && (
                  <td>
                    <Link
                      href={href(scope, { op: "edit-location", id: item.id })}
                      className={textLink}
                    >
                      Редактировать
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {people && (
        <Panel title="Сотрудники">
          <div className={formBody}>
            <MutationForm
              target={target(scope, "grant")}
              label="Выдать доступ"
            >
              <div className="max-w-md">
                <Input
                  caption="Идентификатор сотрудника (OIDC subject)"
                  name="subject"
                  maxLength={200}
                  required
                />
              </div>
            </MutationForm>
          </div>
          {people.items.length ? (
            <Table
              name="Сотрудники"
              columns={["Идентификатор", "Роль", "Действия"]}
            >
              {people.items.map((person) => (
                <tr key={person.subject}>
                  <td className="min-w-38 [overflow-wrap:anywhere]">
                    {person.subject}
                  </td>
                  <td>{roles[person.role]}</td>
                  <td>
                    {person.role === "STAFF" && (
                      <details>
                        <summary className={textLink + " cursor-pointer"}>
                          Отозвать
                        </summary>
                        <MutationForm
                          target={target(scope, "revoke")}
                          label="Подтвердить отзыв"
                          secondary
                        >
                          <input
                            type="hidden"
                            name="subject"
                            value={person.subject}
                          />
                        </MutationForm>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>На этой странице нет сотрудников.</Empty>
          )}
          <Pager
            scope={scope}
            {...people}
          />
        </Panel>
      )}
    </>
  );
}
