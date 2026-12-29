"use client";
import Link from "next/link";
import { ArrowRight, Store } from "lucide-react";
import { buttonClass, textLink } from "@/components/ui/actions";
import useReservations from "./useReservations";
import useOfferPhotos from "./useOfferPhotos";
import useAccountClock from "./useAccountClock";
import ReservationCard from "./ReservationCard";
import Favorites from "./Favorites";
import { isActive } from "./model";
import { AccountEmptyState, AccountSkeleton, panel } from "./ui";

export default function Overview({ partner }: { partner: boolean }) {
  const { items, error, loaded, reload } = useReservations();
  const now = useAccountClock(
    items.flatMap((item) => [item.pickupStartsAt, item.endsAt]),
  );
  const upcoming = items
    .filter((item) => isActive(item, now))
    .sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt))
    .slice(0, 1);
  const photos = useOfferPhotos(upcoming);
  const item = upcoming[0];
  return (
    <div className="grid gap-7">
      <h1 className="text-page font-extrabold tracking-tight">Мой аккаунт</h1>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-7">
          <section
            className={panel + " grid gap-4"}
            aria-label="Предстоящий самовывоз"
          >
            <h2 className="text-dialog font-bold">Предстоящий самовывоз</h2>
            {!loaded || !now ? (
              <AccountSkeleton />
            ) : (
              <>
                {error && (
                  <p
                    role="alert"
                    className="text-label text-error"
                  >
                    Не удалось обновить бронирования.{" "}
                    <button
                      className={textLink}
                      onClick={reload}
                    >
                      Повторить
                    </button>
                  </p>
                )}
                {item ? (
                  <>
                    <ReservationCard
                      item={item}
                      now={now}
                      photo={photos[item.offerId]}
                    />
                    <Link
                      className={buttonClass("primary", "justify-self-end")}
                      href={
                        "/account/reservations?selected=" +
                        encodeURIComponent(item.id)
                      }
                    >
                      Открыть бронь
                      <ArrowRight
                        size={18}
                        aria-hidden="true"
                      />
                    </Link>
                  </>
                ) : (
                  !error && (
                    <AccountEmptyState
                      title="Пока нет активных броней"
                      description="Выберите предложение и заберите заказ в удобное время."
                    />
                  )
                )}
              </>
            )}
          </section>
          <Favorites preview />
        </div>
        <div className="grid gap-5">
          {partner && (
            <section className="grid justify-items-start gap-4 rounded-business bg-primary-dark p-6 text-white">
              <Store
                size={36}
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h2 className="text-dialog font-bold">Кабинет партнёра</h2>
              <p className="text-label">Предложения и бронирования заведения</p>
              <Link
                href="/partner"
                className="mt-2 inline-flex min-h-control items-center gap-2 font-semibold underline underline-offset-4"
              >
                Перейти в кабинет
                <ArrowRight
                  size={18}
                  aria-hidden="true"
                />
              </Link>
            </section>
          )}
          <section className={panel}>
            <h2 className="text-title font-bold">Найти что-нибудь вкусное</h2>
            <p className="mt-3 text-label text-muted-readable">
              Свежие предложения от кафе, пекарен и магазинов Астаны.
            </p>
            <Link
              href="/offers"
              className={
                textLink + " mt-4 inline-flex min-h-control items-center gap-2"
              }
            >
              Открыть каталог
              <ArrowRight
                size={18}
                aria-hidden="true"
              />
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
