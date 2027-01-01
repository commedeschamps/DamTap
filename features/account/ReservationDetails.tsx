"use client";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { Copy, X } from "lucide-react";
import { toast } from "sonner";
import { buttonClass, iconButton, textLink } from "@/components/ui/actions";
import {
  cancelReservation,
  issuePickupCode,
} from "@/features/auth/reservation-api";
import { useSession } from "@/features/auth/Session";
import { ApiError } from "@/shared/api/client";
import type { Reservation } from "@/lib/api";
import { formatPrice } from "@/features/offers/model/price";
import { portionLabel } from "@/features/offers/model/portions";
import { isActive, pickupWindow } from "./model";
import { ReservationStatus } from "./ReservationRow";

export default function ReservationDetails({
  item,
  now,
  stale,
  reload,
  closeHref,
  showTitle,
}: {
  item: Reservation;
  now: number;
  stale: boolean;
  reload: () => void;
  closeHref: string;
  showTitle: boolean;
}) {
  const { expire } = useSession();
  const [updated, setUpdated] = useState<Reservation | null>(null);
  const current = updated ?? item;
  const active = isActive(current, now) && !stale;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [unknown, setUnknown] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const hide = () => setCode("");
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  async function issue() {
    if (lock.current || !active || Date.parse(current.endsAt) <= Date.now())
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    setCode("");
    try {
      const issued = await issuePickupCode(current.id);
      if (document.visibilityState === "visible") setCode(issued);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expire();
      else
        setError(
          error instanceof ApiError && error.status === 409
            ? "Код доступен только в часы выдачи активной брони."
            : "Не удалось получить код. Попробуйте ещё раз.",
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function cancel() {
    if (lock.current || !active || Date.parse(current.endsAt) <= Date.now())
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    setCode("");
    try {
      const response = await cancelReservation(current.id);
      if (response.id !== current.id || response.status !== "CANCELLED")
        throw new Error();
      setUpdated(response);
      setConfirm(false);
      toast.success("Бронирование отменено");
      reload();
    } catch (error) {
      setConfirm(false);
      setUnknown(true);
      if (error instanceof ApiError && error.status === 401) expire();
      else
        setError(
          "Не удалось подтвердить отмену. Проверьте статус брони перед повторной попыткой.",
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function copy() {
    if (!active || Date.parse(current.endsAt) <= Date.now()) return;
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Код скопирован");
    } catch {
      toast.error(
        "Не удалось скопировать. Выделите код и скопируйте его вручную.",
      );
    }
  }
  const pickupStarted = now >= Date.parse(current.pickupStartsAt);

  const showPayment =
    current.requiresPickupCode && current.status === "PICKED_UP";
  const canShowCode = active && !unknown && current.requiresPickupCode;

  return (
    <section
      aria-labelledby="reservation-details-title"
      className="grid gap-5 border-t border-border bg-home px-4 py-5 sm:px-6 sm:py-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2
          id="reservation-details-title"
          tabIndex={-1}
          className="scroll-mt-28 text-title font-extrabold tracking-tight"
        >
          Детали бронирования
        </h2>
        <Link
          href={closeHref}
          scroll={false}
          className={textLink}
        >
          Свернуть{" "}
          <X
            size={16}
            aria-hidden="true"
          />
        </Link>
      </div>

      {showTitle && (
        <div className="grid gap-1">
          <p className="text-body font-bold wrap-anywhere">{current.title}</p>
          <p className="text-label">
            <ReservationStatus
              item={current}
              now={now}
            />
          </p>
        </div>
      )}

      <div
        className={
          "grid items-start gap-5 " +
          (canShowCode
            ? "md:grid-cols-[minmax(0,0.75fr)_minmax(0,1fr)] md:gap-8"
            : "")
        }
      >
        {canShowCode && (
          <div className="grid min-w-0 content-start justify-items-start gap-2">
            <h3 className="font-extrabold">Код выдачи</h3>
            {!pickupStarted && (
              <p className="text-label text-muted-readable">
                Код можно получить с начала самовывоза.
              </p>
            )}
            <div
              aria-live="polite"
              className="max-w-full min-w-0"
            >
              {code && (
                <>
                  <div className="flex items-center gap-2">
                    <strong className="min-w-0 text-title font-extrabold break-all select-all">
                      {code}
                    </strong>
                    <button
                      className={iconButton}
                      aria-label="Скопировать код"
                      onClick={() => void copy()}
                    >
                      <Copy
                        size={18}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <p className="text-label text-muted-readable">
                    Покажите код при получении заказа.
                  </p>
                </>
              )}
            </div>
            <button
              className={
                code
                  ? textLink
                  : buttonClass("primary", "max-w-full whitespace-normal")
              }
              disabled={busy || !pickupStarted}
              onClick={() => void issue()}
            >
              {busy
                ? "Получаем код…"
                : code
                  ? "Обновить код"
                  : "Получить код выдачи"}
            </button>
          </div>
        )}
        <dl
          className={
            "grid content-start gap-3 text-label " +
            (canShowCode
              ? "border-t border-border pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6"
              : "")
          }
        >
          <div>
            <dt className="text-muted-readable">Где забрать</dt>
            {showTitle && (
              <dd className="mt-0.5 font-bold wrap-anywhere">
                {current.venue}
              </dd>
            )}
            <dd className="font-bold wrap-anywhere">{current.address}</dd>
          </div>
          {showTitle && (
            <div>
              <dt className="text-muted-readable">Самовывоз · Астана</dt>
              <dd className="mt-0.5 font-bold tabular-nums">
                {pickupWindow(current)}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-muted-readable">Заказ</dt>
            <dd className="mt-0.5 font-bold tabular-nums">
              {portionLabel(current.quantity)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-readable">Подтверждённая сумма брони</dt>
            <dd className="mt-0.5 font-bold tabular-nums">
              {formatPrice(current.totalPrice)}
            </dd>
          </div>
          {showPayment && (
            <div>
              <dt className="text-muted-readable">Оплата при получении</dt>
              <dd className="mt-0.5 font-bold tabular-nums">
                {current.paidAmountKzt === undefined
                  ? "Заведение ещё не записало оплату"
                  : "Заведение записало " + formatPrice(current.paidAmountKzt)}
              </dd>
            </div>
          )}
          {current.pickupInstructions && (
            <div>
              <dt className="text-muted-readable">Как забрать</dt>
              <dd className="mt-0.5 wrap-anywhere whitespace-pre-line">
                {current.pickupInstructions}
              </dd>
            </div>
          )}
        </dl>
      </div>
      {current.status === "PICKED_UP" && current.restaurantId && (
        <Link
          href={"/restaurants/" + current.restaurantId + "#restaurant-offers"}
          className={textLink + " justify-self-start whitespace-normal"}
        >
          Текущие предложения заведения
        </Link>
      )}
      <p className="text-caption wrap-anywhere text-muted-readable">
        Номер бронирования: {current.id}
      </p>
      {error && (
        <p
          role="alert"
          className="text-label text-error"
        >
          {error}
        </p>
      )}
      {unknown && (
        <button
          className={buttonClass("outline")}
          onClick={reload}
        >
          Проверить статус
        </button>
      )}
      {active && !unknown && (
        <Dialog.Root
          open={confirm}
          onOpenChange={(open) => {
            if (!busy) setConfirm(open);
          }}
        >
          <Dialog.Trigger asChild>
            <button className="min-h-control justify-self-start rounded-small text-label font-bold text-error underline-offset-4 hover:underline">
              Отменить бронирование
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-overlay" />
            <Dialog.Content className="fixed top-1/2 left-1/2 z-50 grid max-h-[85dvh] w-[calc(100%-32px)] max-w-md -translate-1/2 gap-4 overflow-y-auto rounded-business bg-white p-6 shadow-dialog">
              <Dialog.Title className="pr-8 text-dialog font-extrabold">
                Отменить бронирование?
              </Dialog.Title>
              <Dialog.Description className="text-label text-muted-readable">
                Порции вернутся в продажу. Вы сможете забронировать их снова,
                если они будут в наличии.
              </Dialog.Description>
              <div className="grid gap-2">
                <Dialog.Close asChild>
                  <button
                    autoFocus
                    disabled={busy}
                    className={buttonClass()}
                  >
                    Оставить бронирование
                  </button>
                </Dialog.Close>
                <button
                  disabled={busy}
                  className={buttonClass("outline", "text-error")}
                  onClick={() => void cancel()}
                >
                  {busy ? "Отменяем…" : "Подтвердить отмену"}
                </button>
              </div>
              <Dialog.Close asChild>
                <button
                  className={iconButton + " absolute top-3 right-3"}
                  aria-label="Закрыть"
                  disabled={busy}
                >
                  <X
                    size={20}
                    aria-hidden="true"
                  />
                </button>
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </section>
  );
}
