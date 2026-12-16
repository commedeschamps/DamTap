import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClass, textLink } from "@/components/ui/actions";
import { readReservation, type Reservation } from "@/lib/api";
import { requestApi } from "@/shared/api/client";
import { formatPrice } from "@/features/offers/model/price";

const labels = {
  ACTIVE: "Активно",
  CANCELLED: "Отменено",
  PICKED_UP: "Получено",
};
const localTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Almaty",
  dateStyle: "medium",
  timeStyle: "short",
});

export default function ReservationItem({ item }: { item: Reservation }) {
  const [current, setCurrent] = useState(item);
  const [state, setState] = useState<
    "idle" | "confirm" | "sending" | "unknown"
  >("idle");
  const [ended, setEnded] = useState(
    () => Date.parse(current.endsAt) <= Date.now(),
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function checkDeadline() {
      const ms = Date.parse(current.endsAt) - Date.now();
      if (ms <= 0) setEnded(true);
      else timer = setTimeout(checkDeadline, Math.min(ms, 2147483647));
    }
    timer = setTimeout(checkDeadline, 0);
    return () => clearTimeout(timer);
  }, [current.endsAt]);
  async function cancel() {
    if (state !== "confirm" || Date.parse(current.endsAt) <= Date.now()) return;
    setState("sending");
    try {
      const response = await requestApi(
        "/api/reservations/" + encodeURIComponent(current.id) + "/cancel",
        readReservation,
        { method: "POST", headers: { "X-DamTap-Request": "auth" } },
      );
      if (response.id !== current.id || response.status !== "CANCELLED")
        throw new Error();
      setCurrent(response);
      setState("idle");
    } catch {
      setState("unknown");
    }
  }
  return (
    <li className="grid gap-2 border-b border-border py-4">
      <div className="flex flex-wrap justify-between gap-2 font-bold">
        <h2 className="text-body">{current.title}</h2>
        <span
          role="status"
          className="text-label text-primary-dark"
        >
          {current.status === "ACTIVE" && ended
            ? "Срок выдачи истёк"
            : current.status && labels[current.status]}
        </span>
      </div>
      <p>
        {current.venue} · {current.address}
      </p>
      <p>
        {current.quantity} × {formatPrice(current.unitPrice)} ={" "}
        <strong>{formatPrice(current.totalPrice)}</strong>
      </p>
      <p className="text-label text-muted-readable">
        Самовывоз по времени Астаны
        <br />
        {localTime.formatRange(
          new Date(current.pickupStartsAt),
          new Date(current.endsAt),
        )}
      </p>
      <Link
        className={textLink}
        href={"/offers/" + encodeURIComponent(current.offerId)}
      >
        Условия самовывоза
      </Link>
      {!ended && current.status === "ACTIVE" && state === "idle" && (
        <button
          className={textLink}
          onClick={() => setState("confirm")}
        >
          Отменить бронирование
        </button>
      )}
      {!ended && state === "confirm" && (
        <div className="flex flex-wrap gap-3">
          <p className="basis-full">
            Отменить бронирование и вернуть порции в продажу?
          </p>
          <button
            className={buttonClass("outline")}
            onClick={() => setState("idle")}
          >
            Оставить
          </button>
          <button
            className={buttonClass()}
            onClick={() => {
              void cancel();
            }}
          >
            Подтвердить отмену
          </button>
        </div>
      )}
      {state === "sending" && <p role="status">Отменяем бронирование…</p>}
      {state === "unknown" && (
        <p role="alert">
          Не удалось подтвердить отмену. Обновите страницу, чтобы проверить
          статус.
        </p>
      )}
    </li>
  );
}
