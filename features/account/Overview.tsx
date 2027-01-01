"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { textLink } from "@/components/ui/actions";
import { useSession } from "@/features/auth/Session";
import useReservations from "./useReservations";
import useOfferPhotos from "./useOfferPhotos";
import useAccountClock from "./useAccountClock";
import ReservationRow, { ReservationColumnLabels } from "./ReservationRow";
import Favorites from "./Favorites";
import Recommendations from "./Recommendations";
import { isActive, reservationsPath } from "./model";
import {
  AccountEmptyState,
  AccountHeading,
  AccountLoadError,
  AccountSkeleton,
} from "./ui";

export default function Overview({ partner }: { partner: boolean }) {
  const { user } = useSession();
  const { items, error, loaded, reload } = useReservations("recent");
  const now = useAccountClock(
    items.flatMap((item) => [item.pickupStartsAt, item.endsAt]),
  );
  const recent = [...items]
    .sort((a, b) => {
      const activeA = isActive(a, now);
      const activeB = isActive(b, now);
      if (activeA !== activeB) return activeA ? -1 : 1;
      return activeA
        ? Date.parse(a.endsAt) - Date.parse(b.endsAt)
        : Date.parse(b.createdAt) - Date.parse(a.createdAt);
    })
    .slice(0, 3);
  const photos = useOfferPhotos(recent);

  return (
    <div className="grid gap-8 sm:gap-10 lg:gap-11">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-border pb-6">
        <AccountHeading title="Профиль">
          <p className="text-body font-semibold wrap-anywhere text-muted-readable">
            {user?.firstName}
          </p>
        </AccountHeading>
        {partner && (
          <Link
            href="/partner"
            className={textLink}
          >
            Кабинет партнёра{" "}
            <ArrowUpRight
              size={16}
              aria-hidden="true"
            />
          </Link>
        )}
      </div>

      <section
        aria-labelledby="recent-reservations"
        className="grid min-w-0 gap-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2
            id="recent-reservations"
            className="text-dialog leading-tight font-extrabold tracking-tight"
          >
            Бронирования
          </h2>
          {(recent.length > 0 || error) && (
            <Link
              className={textLink}
              href={reservationsPath("active")}
            >
              Все бронирования{" "}
              <ArrowRight
                size={16}
                aria-hidden="true"
              />
            </Link>
          )}
        </div>
        {!loaded || !now ? (
          <AccountSkeleton />
        ) : (
          <>
            {error && (
              <AccountLoadError retry={reload}>
                Не удалось обновить бронирования.
              </AccountLoadError>
            )}
            {recent.length > 0 ? (
              <div>
                <ReservationColumnLabels />
                <ul className="divide-y divide-border border-y border-border">
                  {recent.map((item) => (
                    <li key={item.id}>
                      <ReservationRow
                        item={item}
                        now={now}
                        photo={photos[item.offerId]}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              !error && (
                <AccountEmptyState
                  nested
                  title="У вас пока нет бронирований"
                  description="Выберите блюдо в каталоге. Здесь будут время самовывоза и детали заказа."
                />
              )
            )}
          </>
        )}
      </section>

      <Favorites preview />
      <Recommendations />
    </div>
  );
}
