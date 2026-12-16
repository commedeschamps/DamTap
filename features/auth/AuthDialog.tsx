"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { pickupLabel } from "@/lib/pickup-time";
import { portionLabel } from "@/features/offers/model/portions";
import Logo from "@/components/Logo";
import OfferImage from "@/components/OfferImage";
import { buttonClass, iconButton } from "@/components/ui/actions";
import styles from "@/components/ui/Overlay.module.css";
import { formatPrice } from "@/features/offers/model/price";
import type { Offer } from "@/features/offers/model/offer";
import { readOffer } from "@/features/offers/api/decoder";
import { ApiError, requestApi } from "@/shared/api/client";
import { review, screens, type Mode, type Intent } from "./model";
import { useSession } from "./Session";
import AuthForm from "./AuthForm";

function Summary({ offer, quantity }: { offer: Offer; quantity: number }) {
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
        {formatPrice(offer.price * quantity)}
        <span className="block text-caption font-medium">
          {portionLabel(quantity)}
        </span>
      </strong>
    </div>
  );
}

function Review({ intent }: { intent: Intent }) {
  const [result, setResult] = useState<{
    offer?: Offer;
    pickup?: string;
    message: string;
  }>({
    message: "Проверяем цену и остаток…",
  });
  useEffect(() => {
    const controller = new AbortController();
    void requestApi(
      "/api/offers/" + encodeURIComponent(intent.offerId),
      readOffer,
      {
        signal: controller.signal,
      },
    )
      .then((offer) => {
        if (controller.signal.aborted) return;
        if (
          offer.id !== intent.offerId ||
          location.pathname + location.search + location.hash !== intent.route
        )
          throw new Error();
        const now = Date.now();
        setResult({
          offer,
          pickup: pickupLabel(offer.pickupStartsAt, offer.endsAt, now),
          message: review(intent, offer, now),
        });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            message:
              err instanceof ApiError && err.status === 404
                ? "Предложение больше недоступно."
                : "Не удалось проверить предложение. Откройте его снова.",
          });
      });
    return () => controller.abort();
  }, [intent]);
  return (
    <div
      className="grid gap-4"
      role="status"
    >
      {result.offer && (
        <Summary
          offer={result.offer}
          quantity={intent.quantity}
        />
      )}
      <p>{result.message}</p>
      {result.offer && <p className="text-label">{result.pickup}</p>}
      {result.offer && result.offer.price !== intent.price && (
        <p>
          Было {formatPrice(intent.price * intent.quantity)}, сейчас{" "}
          {formatPrice(result.offer.price * intent.quantity)}.
        </p>
      )}
      <p className="text-label text-muted-readable">
        Подтверждение брони пока недоступно. Заказ не создан.
      </p>
      <Dialog.Close className={buttonClass()}>К предложению</Dialog.Close>
    </div>
  );
}

export default function AuthDialog({ offer }: { offer: Offer }) {
  const [intent, setIntent] = useState<Intent | null>(null);
  const [mode, setMode] = useState<Mode>("login");
  const [quantity, setQuantity] = useState(1);
  const { user, loading, enabled } = useSession();
  const requested = Math.min(quantity, offer.quantityLeft);
  return (
    <>
      <label className="flex items-center justify-between gap-2 text-label font-semibold">
        Количество порций
        <select
          className="min-h-control rounded-small border border-control-border bg-white px-3"
          value={requested}
          onChange={(event) => setQuantity(Number(event.target.value))}
        >
          {Array.from({ length: Math.min(3, offer.quantityLeft) }, (_, i) => (
            <option
              key={i}
              value={i + 1}
            >
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      <p
        className="flex justify-between text-label"
        aria-live="polite"
      >
        Сумма по текущей цене{" "}
        <strong>{formatPrice(offer.price * requested)}</strong>
      </p>
      <Dialog.Root
        open={!!intent}
        onOpenChange={(open) => {
          setMode("login");
          setIntent(
            open
              ? {
                  action: "reserve",
                  offerId: offer.id,
                  price: offer.price,
                  quantity: requested,
                  route: location.pathname + location.search + location.hash,
                }
              : null,
          );
        }}
      >
        <Dialog.Trigger
          className={buttonClass("outline")}
          disabled={loading}
        >
          {user
            ? "Проверить предложение"
            : enabled
              ? "Войти для проверки"
              : "О бронировании"}
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay
            className={
              styles.filterOverlay +
              " grid place-items-center overflow-y-auto overscroll-contain p-3 phone:p-0"
            }
          >
            <Dialog.Content
              className={[
                "relative grid w-full max-w-112 min-w-0 gap-3",
                "rounded-section bg-white",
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
                >
                  <X />
                </Dialog.Close>
              </div>
              <div>
                <Dialog.Title className="text-dialog font-extrabold">
                  {user
                    ? "Проверка предложения"
                    : mode === "login"
                      ? "Ещё один шаг"
                      : screens[mode][0]}
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-label text-muted-readable">
                  {user
                    ? "Проверьте цену и количество."
                    : mode === "login"
                      ? "Для бронирования нужен аккаунт. Бронирование пока недоступно."
                      : screens[mode][1]}
                </Dialog.Description>
              </div>
              {user && intent ? (
                <Review intent={intent} />
              ) : (
                <>
                  {(mode === "login" || mode === "register") && (
                    <Summary
                      offer={offer}
                      quantity={intent?.quantity ?? 1}
                    />
                  )}
                  <AuthForm
                    key={mode}
                    mode={mode}
                    switchMode={setMode}
                  />
                </>
              )}
            </Dialog.Content>
          </Dialog.Overlay>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
