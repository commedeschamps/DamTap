import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { buttonClass, textLink } from "@/components/ui/actions";
import type { Reservation } from "@/lib/api";
import { ApiError } from "@/shared/api/client";
import { formatPrice } from "@/features/offers/model/price";
import { cancelReservation, issuePickupCode } from "./reservation-api";
import { useSession } from "./Session";

const labels = {
  ACTIVE: "Активно",
  CANCELLED: "Отменено",
  PICKED_UP: "Получено",
  EXPIRED: "Срок выдачи истёк",
  NO_SHOW: "Заказ не забрали",
};
const localTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Almaty",
  dateStyle: "medium",
  timeStyle: "short",
});

export default function ReservationItem({
  item,
  reload,
}: {
  item: Reservation;
  reload: () => void;
}) {
  const { expire } = useSession();
  const submitting = useRef(false);
  const [current, setCurrent] = useState(item);
  const [pickupCode, setPickupCode] = useState("");
  const [issuing, setIssuing] = useState(false);
  const [codeError, setCodeError] = useState("");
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
    if (
      submitting.current ||
      state !== "confirm" ||
      Date.parse(current.endsAt) <= Date.now()
    )
      return;
    submitting.current = true;
    setState("sending");
    try {
      const response = await cancelReservation(current.id);
      if (response.id !== current.id || response.status !== "CANCELLED")
        throw new Error();
      setCurrent(response);
      setState("idle");
    } catch (error) {
      setState("unknown");
      if (error instanceof ApiError && error.status === 401) {
        expire();
      }
    } finally {
      submitting.current = false;
    }
  }
  async function requestPickupCode() {
    if (submitting.current) return;
    submitting.current = true;
    setPickupCode("");
    setCodeError("");
    setIssuing(true);
    try {
      setPickupCode(await issuePickupCode(current.id));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expire();
      else if (error instanceof ApiError && error.status === 409) {
        setCodeError("Код можно получить в часы выдачи активной брони.");
      } else {
        setCodeError("Не удалось получить код. Попробуйте ещё раз.");
      }
    } finally {
      submitting.current = false;
      setIssuing(false);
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
      {current.pickupInstructions && (
        <p className="text-label">{current.pickupInstructions}</p>
      )}
      <Link
        className={textLink}
        href={"/offers/" + encodeURIComponent(current.offerId)}
      >
        Условия самовывоза
      </Link>
      {!ended &&
        current.status === "ACTIVE" &&
        current.requiresPickupCode &&
        state === "idle" && (
          <div className="grid justify-items-start gap-2">
            <button
              className={buttonClass("outline")}
              type="button"
              disabled={issuing}
              onClick={() => void requestPickupCode()}
            >
              {issuing
                ? "Получаем код…"
                : pickupCode
                  ? "Обновить код получения"
                  : "Получить код выдачи"}
            </button>
            {pickupCode && (
              <p role="status">
                Покажите код сотруднику при получении.{" "}
                <strong className="break-all">{pickupCode}</strong>
              </p>
            )}
            {codeError && (
              <p
                role="alert"
                className="text-error"
              >
                {codeError}
              </p>
            )}
          </div>
        )}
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
        <div className="grid justify-items-start gap-2">
          <p role="alert">Не удалось подтвердить отмену.</p>
          <button
            className={textLink}
            type="button"
            onClick={reload}
          >
            Проверить статус
          </button>
        </div>
      )}
    </li>
  );
}
