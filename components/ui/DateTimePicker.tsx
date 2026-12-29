"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from "react";
import * as Popover from "./Popover";
import { inputField } from "./fields";

type Props = Pick<ComponentProps<"input">, "name" | "required" | "disabled"> & {
  label: string;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
};

const datePattern = "[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])";
const timePattern = "([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?";
const almatyDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Almaty",
});
const monthFormat = new Intl.DateTimeFormat("ru", {
  year: "numeric",
  month: "long",
  timeZone: "UTC",
});
const dayFormat = new Intl.DateTimeFormat("ru", {
  dateStyle: "full",
  timeZone: "UTC",
});
const button =
  "grid min-h-control min-w-control place-items-center rounded-small text-primary hover:bg-green-soft";
const fieldClass = inputField + " w-full pr-12 tabular-nums";

function dayValue(date: Date) {
  return date.toISOString().slice(0, 10);
}
function parseDate(value: string) {
  const date = new Date(value + "T00:00:00Z");
  return /^\d{4}-\d\d-\d\d$/.test(value) &&
    value.slice(0, 4) !== "0000" &&
    Number.isFinite(+date) &&
    dayValue(date) === value
    ? date
    : null;
}
function shift(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function DatePicker({
  label,
  value,
  defaultValue = "",
  onValueChange,
  ...props
}: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const [local, setLocal] = useState(defaultValue);
  const current = value ?? local;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<Date | null>(null);
  const month = active ? new Date(active) : null;
  month?.setUTCDate(1);
  const count = month ? shift(month, 32 - month.getUTCDate()) : null;
  count?.setUTCDate(1);
  const days = month && count ? Math.round((+count - +month) / 86400000) : 0;

  function change(next: string) {
    setLocal(next);
    onValueChange?.(next);
  }
  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    document.getElementById(pendingFocus.current)?.focus();
    pendingFocus.current = null;
  }, [active]);

  function move(date: Date) {
    const iso = dayValue(date);
    if (!parseDate(iso)) return;
    const targetId = id + iso;
    const element = document.getElementById(targetId);
    if (element) element.focus();
    else pendingFocus.current = targetId;
    setActive(date);
  }
  function moveMonth(amount: number) {
    if (!month) return;
    const date = new Date(month);
    date.setUTCMonth(date.getUTCMonth() + amount);
    if (parseDate(dayValue(date))) setActive(date);
  }
  function navigate(event: KeyboardEvent<HTMLButtonElement>, date: Date) {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[
      event.key
    ];
    if (delta === undefined) return;
    event.preventDefault();
    move(shift(date, delta));
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(open) => {
        if (open)
          setActive(
            parseDate(current) ?? parseDate(almatyDate.format(new Date())),
          );
        setOpen(open);
      }}
    >
      <Popover.Anchor asChild>
        <div className="relative min-w-0">
          <input
            ref={input}
            {...props}
            aria-label={label}
            placeholder="ГГГГ-ММ-ДД"
            value={current}
            pattern={datePattern}
            title="ГГГГ-ММ-ДД"
            className={fieldClass}
            onChange={(event) => {
              const next = event.target.value;
              event.target.setCustomValidity(
                next && !parseDate(next)
                  ? "Введите дату в формате ГГГГ-ММ-ДД"
                  : "",
              );
              change(next);
            }}
          />
          <Popover.Trigger
            type="button"
            aria-label={"Открыть календарь: " + label}
            disabled={props.disabled}
            className={button + " absolute inset-y-0 right-0"}
          >
            <CalendarDays
              aria-hidden
              size={16}
            />
          </Popover.Trigger>
        </div>
      </Popover.Anchor>
      <Popover.Content
        aria-label={label}
        className="w-86 p-2"
        onOpenAutoFocus={(event) => {
          if (!active) return;
          event.preventDefault();
          document.getElementById(id + dayValue(active))?.focus();
        }}
      >
        {month && active && (
          <>
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label="Предыдущий месяц"
                className={button}
                onClick={() => moveMonth(-1)}
              >
                <ChevronLeft
                  aria-hidden
                  size={16}
                />
              </button>
              <p
                aria-live="polite"
                className="text-label font-bold first-letter:uppercase"
              >
                {monthFormat.format(month)}
              </p>
              <button
                type="button"
                aria-label="Следующий месяц"
                className={button}
                onClick={() => moveMonth(1)}
              >
                <ChevronRight
                  aria-hidden
                  size={16}
                />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-px text-center">
              {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day) => (
                <span
                  key={day}
                  className="py-1 text-caption text-muted-readable"
                >
                  {day}
                </span>
              ))}
              {Array.from(
                { length: (month.getUTCDay() + 6) % 7 },
                (_, index) => (
                  <span
                    key={index}
                    aria-hidden
                  />
                ),
              )}
              {Array.from({ length: days }, (_, index) => {
                const date = shift(month, index);
                const iso = dayValue(date);
                return (
                  <button
                    type="button"
                    key={iso}
                    id={id + iso}
                    aria-label={dayFormat.format(date)}
                    aria-pressed={iso === current}
                    tabIndex={iso === dayValue(active) ? 0 : -1}
                    className="min-h-control rounded-small text-label hover:bg-green-soft aria-pressed:bg-primary aria-pressed:text-white"
                    onKeyDown={(event) => navigate(event, date)}
                    onClick={() => {
                      input.current?.setCustomValidity("");
                      change(iso);
                      setOpen(false);
                    }}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </Popover.Content>
    </Popover.Root>
  );
}

export function TimePicker({
  label,
  value,
  defaultValue = "",
  onValueChange,
  ...props
}: Props) {
  const [local, setLocal] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const current = value ?? local;
  function change(next: string) {
    setLocal(next);
    onValueChange?.(next);
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={setOpen}
    >
      <Popover.Anchor asChild>
        <div className="relative min-w-0">
          <input
            {...props}
            aria-label={label}
            value={current}
            onChange={(event) => change(event.target.value)}
            className={fieldClass}
            pattern={timePattern}
            title="ЧЧ:ММ или ЧЧ:ММ:СС"
            placeholder="ЧЧ:ММ"
          />
          <Popover.Trigger
            type="button"
            aria-label={"Выбрать время: " + label}
            disabled={props.disabled}
            className={button + " absolute inset-y-0 right-0"}
          >
            <Clock
              size={16}
              aria-hidden
            />
          </Popover.Trigger>
        </div>
      </Popover.Anchor>
      <Popover.Content
        aria-label={label}
        className="w-68 p-2"
      >
        <div className="grid grid-cols-4 gap-1">
          {Array.from({ length: 24 }, (_, hour) => {
            const time = String(hour).padStart(2, "0") + ":00";
            return (
              <button
                key={time}
                type="button"
                aria-pressed={current === time}
                className="min-h-control rounded-small text-label tabular-nums hover:bg-green-soft aria-pressed:bg-primary aria-pressed:text-white"
                onClick={() => {
                  change(time);
                  setOpen(false);
                }}
              >
                {time}
              </button>
            );
          })}
        </div>
      </Popover.Content>
    </Popover.Root>
  );
}

export function DateTimePicker({
  defaultValue = "",
  label,
  name,
  required,
  disabled,
}: Props) {
  const [initialDate, initialTime] = defaultValue.split("T");
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime ?? "");
  return (
    <div className="grid min-w-0 grid-cols-2 gap-2">
      <input
        type="hidden"
        name={name}
        disabled={disabled}
        value={date && time ? date + "T" + time : ""}
      />
      <DatePicker
        label={label + ", дата"}
        value={date}
        onValueChange={setDate}
        required={required || Boolean(time)}
        disabled={disabled}
      />
      <TimePicker
        label={label + ", время"}
        value={time}
        onValueChange={setTime}
        required={required || Boolean(date)}
        disabled={disabled}
      />
    </div>
  );
}
