import { CalendarDays, Store } from "lucide-react";
import OfferImage from "@/components/OfferImage";
import type { Reservation } from "@/lib/api";
import { formatPrice } from "@/features/offers/model/price";
import { portionLabel } from "@/features/offers/model/portions";
import { isActive, pickupWindow, reservationLabel } from "./model";

export function ReservationStatusBadge({
  item,
  now,
}: {
  item: Reservation;
  now: number;
}) {
  return (
    <span
      className={
        "inline-flex rounded-small px-2.5 py-1 text-caption font-semibold " +
        (isActive(item, now)
          ? "bg-sage text-success"
          : "bg-surface-subtle text-muted-readable")
      }
    >
      {reservationLabel(item, now)}
    </span>
  );
}
export default function ReservationCard({
  item,
  photo,
  now,
}: {
  item: Reservation;
  photo?: string;
  now: number;
}) {
  return (
    <div className="flex items-stretch gap-4 phone:gap-3">
      <div className="relative min-h-36 w-[34%] shrink-0 overflow-hidden rounded-button bg-surface-subtle phone:min-h-28 phone:w-24">
        <OfferImage
          key={photo}
          path={photo ?? ""}
          alt={item.title}
          fill
          sizes="(max-width: 767px) 96px, 190px"
        />
      </div>
      <div className="min-w-0 flex-1 py-1">
        <ReservationStatusBadge
          item={item}
          now={now}
        />
        <h3 className="mt-2 text-title font-bold wrap-anywhere phone:text-body">
          {item.title}
        </h3>
        <p className="mt-2 flex items-start gap-2 text-label text-muted-readable">
          <Store
            size={17}
            className="shrink-0"
            aria-hidden="true"
          />
          {item.venue}
        </p>
        <p className="mt-2 flex items-start gap-2 text-label text-muted-readable">
          <CalendarDays
            size={17}
            className="shrink-0"
            aria-hidden="true"
          />
          {pickupWindow(item)}
        </p>
        <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <strong className="text-price font-bold tabular-nums phone:text-title">
            {formatPrice(item.totalPrice)}
          </strong>
          <span className="text-label text-muted-readable">
            {portionLabel(item.quantity)}
          </span>
        </p>
      </div>
    </div>
  );
}
