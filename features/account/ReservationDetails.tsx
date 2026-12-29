"use client";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Copy, X, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { buttonClass, iconButton } from "@/components/ui/actions";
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
import { ReservationStatusBadge } from "./ReservationCard";
import { panel } from "./ui";

export default function ReservationDetails({
  item,
  now,
  stale,
  reload,
}: {
  item: Reservation;
  now: number;
  stale: boolean;
  reload: () => void;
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
      setCode(await issuePickupCode(current.id));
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
  return (
    <section
      aria-labelledby="reservation-details-title"
      className={panel + " grid gap-4"}
    >
      <div>
        <h2
          id="reservation-details-title"
          tabIndex={-1}
          className="text-title font-bold"
        >
          Детали бронирования
        </h2>
        <p className="mt-1 text-caption wrap-anywhere text-muted-readable">
          № {current.id}
        </p>
      </div>
      <ReservationStatusBadge
        item={current}
        now={now}
      />
      {active && !unknown && current.requiresPickupCode && (
        <div className="grid gap-3 rounded-card bg-sage p-4">
          <h3 className="font-bold">Код получения</h3>
          {code && (
            <>
              <div className="flex items-center gap-2">
                <strong className="min-w-0 flex-1 text-title break-all select-all">
                  {code}
                </strong>
                <button
                  className={iconButton}
                  aria-label="Скопировать код"
                  onClick={() => void copy()}
                >
                  <Copy size={20} />
                </button>
              </div>
              <p className="text-label">Покажите код сотруднику заведения.</p>
            </>
          )}
          <button
            className={buttonClass("outline")}
            disabled={busy || now < Date.parse(current.pickupStartsAt)}
            onClick={() => void issue()}
          >
            {busy
              ? "Получаем код…"
              : code
                ? "Обновить код получения"
                : "Получить код выдачи"}
          </button>
          {now < Date.parse(current.pickupStartsAt) && (
            <p className="text-label text-muted-readable">
              Код появится в часы самовывоза.
            </p>
          )}
        </div>
      )}
      <dl className="grid divide-y divide-border text-label">
        {[
          ["Предложение", current.title],
          ["Время получения · Астана", pickupWindow(current)],
          ["Заведение", current.venue],
          ["Адрес", current.address],
          ["Количество", portionLabel(current.quantity)],
          ["Итоговая сумма", formatPrice(current.totalPrice)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="py-3"
          >
            <dt className="text-muted-readable">{label}</dt>
            <dd className="mt-1 text-body font-semibold wrap-anywhere">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {current.pickupInstructions && (
        <div>
          <h3 className="text-label font-bold">Как забрать заказ</h3>
          <p className="mt-2 text-label wrap-anywhere whitespace-pre-line">
            {current.pickupInstructions}
          </p>
        </div>
      )}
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
            <button className={buttonClass("outline", "text-error")}>
              <Trash2
                size={18}
                aria-hidden="true"
              />
              Отменить бронирование
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-overlay" />
            <Dialog.Content className="fixed top-1/2 left-1/2 z-50 grid max-h-[85dvh] w-[calc(100%-32px)] max-w-md -translate-1/2 gap-4 overflow-y-auto rounded-business bg-home p-6 shadow-dialog">
              <Dialog.Title className="pr-8 text-dialog font-bold">
                Отменить бронирование?
              </Dialog.Title>
              <Dialog.Description className="text-label text-muted-readable">
                Порции вернутся в продажу. Чтобы забрать заказ позже,
                понадобится новая бронь.
              </Dialog.Description>
              <Dialog.Close asChild>
                <button
                  autoFocus
                  disabled={busy}
                  className={buttonClass("outline")}
                >
                  Оставить бронирование
                </button>
              </Dialog.Close>
              <button
                disabled={busy}
                className={buttonClass()}
                onClick={() => void cancel()}
              >
                {busy ? "Отменяем…" : "Подтвердить отмену"}
              </button>
              <Dialog.Close asChild>
                <button
                  className={iconButton + " absolute top-3 right-3"}
                  aria-label="Закрыть"
                  disabled={busy}
                >
                  <X size={20} />
                </button>
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </section>
  );
}
