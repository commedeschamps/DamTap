"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import Logo from "@/components/Logo";
import OfferImage from "@/components/OfferImage";
import { buttonClass, iconButton, textLink } from "@/components/ui/actions";
import styles from "@/components/ui/Overlay.module.css";
import { readOffer } from "@/features/offers/api/decoder";
import type { Offer } from "@/features/offers/model/offer";
import { portionLabel } from "@/features/offers/model/portions";
import { formatPrice } from "@/features/offers/model/price";
import type { Reservation } from "@/lib/api";
import { pickupLabel } from "@/lib/pickup-time";
import { ApiError, requestApi } from "@/shared/api/client";
import {
  changedUnitPrice,
  createReservation,
  uncertainReservation,
} from "./reservation-api";
import { authPath } from "./model";
import {
  clearReservation,
  pendingReservation,
  rememberReservation,
  reservationAttempt,
  type ReservationAttempt,
} from "./reservation-attempt";
import { maxPortions } from "./reservation-input";
import { useSession } from "./Session";

const history = "/account/reservations";

type Result =
  | { kind: "review" | "sending" | "unknown" }
  | { kind: "changed"; previous: number }
  | { kind: "error"; message: string; blocked?: boolean }
  | { kind: "done"; receipt: Reservation };

function Summary({
  offer,
  quantity,
  unitPrice,
}: {
  offer: Offer;
  quantity: number;
  unitPrice: number;
}) {
  return (
    <div className="flex items-center gap-3 rounded-button bg-cream p-3 text-label">
      <div className="relative size-14 shrink-0 overflow-hidden rounded-small [&_img]:object-cover">
        <OfferImage
          path={offer.image}
          alt=""
          fill
          sizes="56px"
        />
      </div>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <strong>{offer.title}</strong>
        <p className="text-meta text-muted-readable">{offer.venue}</p>
      </div>
      <strong className="text-primary-dark">
        {formatPrice(unitPrice * quantity)}
        <span className="block text-caption font-medium">
          {portionLabel(quantity)}
        </span>
      </strong>
    </div>
  );
}

function BookingDialog({
  offer,
  unavailable,
  customer,
  now,
}: {
  offer: Offer;
  unavailable: boolean;
  customer: string;
  now: number;
}) {
  const { expire } = useSession();
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [remaining, setRemaining] = useState(offer.quantityLeft);
  const [unitPrice, setUnitPrice] = useState(offer.price);
  const [result, setResult] = useState<Result>({ kind: "review" });
  const pending = useRef<ReservationAttempt | null>(null);
  const keepKey = useRef(false);
  const selected = useRef(false);
  const request = useRef<AbortController | null>(null);
  const requested = Math.min(quantity, remaining, maxPortions);
  const sending = result.kind === "sending";
  const receipt = result.kind === "done" ? result.receipt : null;

  useEffect(() => () => request.current?.abort(), []);

  function changeOpen(next: boolean) {
    if (request.current) return;
    if (next) {
      const prior = pending.current ?? pendingReservation(customer, offer.id);
      if (prior && (!selected.current || prior.input.quantity === requested)) {
        pending.current = prior;
        keepKey.current = true;
        setQuantity(prior.input.quantity);
        setUnitPrice(prior.input.expectedUnitPrice);
        setResult({ kind: "unknown" });
      } else {
        keepKey.current = false;
        setQuantity(requested);
        setResult({ kind: "review" });
      }
    }
    setOpen(next);
  }

  async function submit() {
    if (request.current || result.kind === "done") return;
    if ((unavailable || quantity > remaining) && !keepKey.current) return;
    const intent = reservationAttempt(
      { offerId: offer.id, quantity, expectedUnitPrice: unitPrice },
      keepKey.current ? pending.current : null,
    );
    pending.current = intent;
    keepKey.current = true;
    rememberReservation(customer, intent);
    const controller = new AbortController();
    request.current = controller;
    setResult({ kind: "sending" });

    function finishAttempt() {
      clearReservation(customer, intent);
      pending.current = null;
      keepKey.current = false;
    }

    try {
      const confirmed = await createReservation(intent, controller.signal);
      if (controller.signal.aborted) return;
      finishAttempt();
      setRemaining(confirmed.quantityLeft);
      setResult({ kind: "done", receipt: confirmed });
    } catch (error) {
      if (controller.signal.aborted) return;
      const price = changedUnitPrice(error);
      if (price !== null) {
        finishAttempt();
        setUnitPrice(price);
        setResult({
          kind: "changed",
          previous: intent.input.expectedUnitPrice,
        });
        return;
      }
      if (error instanceof ApiError && error.status === 401) {
        expire();
        return;
      }
      if (uncertainReservation(error)) {
        setResult({ kind: "unknown" });
        return;
      }
      if (error instanceof ApiError && error.status === 409) {
        if (error.problem?.code === "IDEMPOTENCY_KEY_REUSED") {
          finishAttempt();
          setResult({
            kind: "error",
            blocked: true,
            message: "Ключ уже использован. Проверьте историю бронирований.",
          });
          return;
        }
        const latest = await requestApi(
          "/api/offers/" + encodeURIComponent(offer.id),
          readOffer,
          { signal: controller.signal },
        ).catch(() => null);
        if (controller.signal.aborted) return;
        if (latest?.id === offer.id) {
          setRemaining(latest.quantityLeft);
          if (Date.parse(latest.endsAt) <= Date.now()) {
            setResult({
              kind: "error",
              blocked: true,
              message: "Срок предложения истёк.",
            });
            return;
          }
          if (latest.quantityLeft < quantity) {
            setResult({
              kind: "error",
              blocked: true,
              message:
                latest.quantityLeft === 0
                  ? "Все порции разобрали."
                  : "Недостаточно порций. Вернитесь к предложению и выберите меньше.",
            });
            return;
          }
        }
      }
      const missing = error instanceof ApiError && error.status === 404;
      if (missing) finishAttempt();
      setResult({
        kind: "error",
        blocked: missing,
        message: missing
          ? "Предложение больше недоступно."
          : error instanceof ApiError
            ? error.message
            : "Не удалось оформить бронь.",
      });
    } finally {
      request.current = null;
    }
  }

  let confirmLabel = "Подтвердить бронирование";
  if (result.kind === "sending") confirmLabel = "Бронируем…";
  else if (result.kind === "changed") confirmLabel = "Подтвердить новую цену";
  else if (result.kind === "unknown") confirmLabel = "Повторить запрос";

  const blocked =
    (result.kind === "error" && result.blocked) ||
    (result.kind === "review" && unavailable) ||
    (result.kind === "changed" && (unavailable || quantity > remaining));

  return (
    <>
      {!unavailable && remaining > 0 && (
        <>
          <label className="flex items-center justify-between gap-2 text-label font-semibold">
            Количество порций
            <select
              className="min-h-control rounded-small border border-control-border bg-white px-3"
              value={requested}
              onChange={(event) => {
                selected.current = true;
                setQuantity(Number(event.target.value));
              }}
            >
              {Array.from(
                { length: Math.min(maxPortions, remaining) },
                (_, i) => (
                  <option
                    key={i}
                    value={i + 1}
                  >
                    {i + 1}
                  </option>
                ),
              )}
            </select>
          </label>
          <p
            className="flex justify-between text-label"
            aria-live="polite"
          >
            Сумма по текущей цене
            <strong>{formatPrice(unitPrice * requested)}</strong>
          </p>
        </>
      )}
      <Dialog.Root
        open={open}
        onOpenChange={changeOpen}
      >
        {(!unavailable && remaining > 0) || open ? (
          <Dialog.Trigger
            disabled={unavailable || remaining === 0}
            className={buttonClass("outline")}
          >
            Забронировать
          </Dialog.Trigger>
        ) : (
          !unavailable && (
            <p
              role="status"
              className="text-label"
            >
              Все порции разобрали.
            </p>
          )
        )}
        <Dialog.Portal>
          <Dialog.Overlay
            className={
              styles.filterOverlay +
              " grid place-items-center overflow-y-auto overscroll-contain p-3 phone:p-0"
            }
          >
            <Dialog.Content
              className={[
                "relative grid w-full max-w-112 min-w-0 gap-4 rounded-section bg-white",
                "p-7 shadow-dialog phone:min-h-dvh phone:max-w-none phone:content-start phone:rounded-none phone:px-5",
                "phone:pt-[calc(var(--space-5)+env(safe-area-inset-top))]",
                "phone:pb-[calc(var(--space-5)+env(safe-area-inset-bottom))]",
              ].join(" ")}
            >
              <div className="flex items-center justify-between">
                <Logo />
                <Dialog.Close
                  className={iconButton}
                  aria-label="Закрыть"
                  disabled={sending}
                >
                  <X />
                </Dialog.Close>
              </div>
              <div>
                <Dialog.Title className="text-dialog font-extrabold">
                  {receipt ? "Бронирование" : "Подтверждение брони"}
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-label text-muted-readable">
                  {receipt
                    ? "Детали доступны в истории бронирований."
                    : "Проверьте количество, цену и время самовывоза."}
                </Dialog.Description>
              </div>
              <Summary
                offer={offer}
                quantity={receipt?.quantity ?? quantity}
                unitPrice={receipt?.unitPrice ?? unitPrice}
              />
              {receipt ? (
                <>
                  <p
                    role="status"
                    className="font-semibold text-primary-dark"
                  >
                    {receipt.status === "CANCELLED"
                      ? "Эта бронь уже отменена."
                      : receipt.status === "PICKED_UP"
                        ? "Эта бронь уже получена."
                        : "Бронь создана."}
                  </p>
                  <p className="text-label">
                    {pickupLabel(receipt.pickupStartsAt, receipt.endsAt, now)}
                  </p>
                  <Link
                    href={history}
                    className={buttonClass()}
                  >
                    Мои бронирования
                  </Link>
                </>
              ) : (
                <>
                  <p className="text-label">
                    {pickupLabel(offer.pickupStartsAt, offer.endsAt, now)}
                  </p>
                  {result.kind === "changed" && (
                    <p role="alert">
                      Цена изменилась с {formatPrice(result.previous)} до{" "}
                      {formatPrice(unitPrice)} за порцию. Подтвердите новую
                      цену.
                    </p>
                  )}
                  {result.kind === "error" && (
                    <p
                      role="alert"
                      className="text-error"
                    >
                      {result.message}
                    </p>
                  )}
                  {result.kind === "unknown" && (
                    <p role="alert">
                      Не получили ответ о брони. Повторите запрос или проверьте
                      историю.
                    </p>
                  )}
                  {sending && (
                    <p
                      role="status"
                      className="sr-only"
                    >
                      Оформляем бронирование…
                    </p>
                  )}
                  {blocked ? (
                    <Dialog.Close className={buttonClass("outline")}>
                      К предложению
                    </Dialog.Close>
                  ) : (
                    <button
                      className={buttonClass()}
                      type="button"
                      disabled={sending}
                      onClick={() => void submit()}
                    >
                      {confirmLabel}
                    </button>
                  )}
                  {(result.kind === "unknown" || result.kind === "error") && (
                    <Link
                      className={textLink}
                      href={history}
                    >
                      Мои бронирования
                    </Link>
                  )}
                </>
              )}
            </Dialog.Content>
          </Dialog.Overlay>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

export default function AuthDialog({
  offer,
  unavailable,
  now,
}: {
  offer: Offer;
  unavailable: boolean;
  now: number;
}) {
  const { user, enabled, loading, expired } = useSession();
  if (user && !loading) {
    return (
      <BookingDialog
        key={user.id}
        customer={user.id}
        offer={offer}
        unavailable={unavailable}
        now={now}
      />
    );
  }
  if (unavailable) return null;
  if (!enabled || loading) {
    return (
      <button
        type="button"
        className={buttonClass("outline")}
        disabled
      >
        {loading ? "Проверяем сессию…" : "Бронирование недоступно"}
      </button>
    );
  }
  return (
    <>
      {expired && (
        <p
          role="status"
          className="text-label"
        >
          Сессия истекла. Войдите снова, чтобы продолжить.
        </p>
      )}
      <Link
        className={buttonClass("outline")}
        prefetch={false}
        href={authPath(
          "login",
          "/offers/" + encodeURIComponent(offer.id),
          expired ? "session" : undefined,
        )}
      >
        Войти для бронирования
      </Link>
    </>
  );
}
