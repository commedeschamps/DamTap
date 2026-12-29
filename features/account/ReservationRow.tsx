import Link from "next/link";
import { ChevronDown, ChevronRight, ShoppingBag } from "lucide-react";

import OfferImage from "@/components/OfferImage";
import type { Reservation } from "@/lib/api";
import { formatPrice } from "@/features/offers/model/price";
import {
  isActive,
  pickupWindow,
  reservationLabel,
  reservationsPath,
} from "./model";

export function ReservationColumnLabels() {
  return (
    <div
      aria-hidden="true"
      className="reservation-columns pb-2 text-caption font-semibold text-muted-readable"
    >
      <span className="col-span-2 col-start-1">Предложение</span>
      <span>Самовывоз</span>
      <span className="text-right">Сумма</span>
    </div>
  );
}

export function ReservationStatus({
  item,
  now,
}: {
  item: Reservation;
  now: number;
}) {
  const tone = isActive(item, now)
    ? "font-bold text-success"
    : "text-muted-readable";
  return <span className={tone}>{reservationLabel(item, now)}</span>;
}

export default function ReservationRow({
  item,
  photo,
  now,
  href,
  expanded,
}: {
  item: Reservation;
  photo?: string;
  now: number;
  href?: string;
  expanded?: boolean;
}) {
  const tab = isActive(item, now) ? "active" : "history";
  const Chevron = expanded === undefined ? ChevronRight : ChevronDown;

  return (
    <Link
      href={href ?? reservationsPath(tab, item.id)}
      id={"reservation-" + item.id}
      scroll={false}
      aria-expanded={expanded}
      className="reservation-row group hover:bg-cream focus-visible:relative focus-visible:z-1"
    >
      <div
        aria-hidden="true"
        className="reservation-photo relative grid size-12 place-items-center overflow-hidden rounded-small bg-surface-subtle text-muted-readable md:size-15"
      >
        {photo ? (
          <OfferImage
            key={photo}
            path={photo}
            alt=""
            fill
            sizes="(min-width: 768px) 60px, 48px"
          />
        ) : (
          <ShoppingBag
            size={19}
            strokeWidth={1.5}
          />
        )}
      </div>
      <div className="reservation-item grid min-w-0 gap-0.5">
        <span className="text-body leading-snug font-bold wrap-anywhere group-hover:text-primary-dark">
          {item.title}
        </span>
        <span className="text-label wrap-anywhere text-muted-readable">
          {item.venue}
        </span>
      </div>
      <span className="reservation-pickup text-label leading-snug tabular-nums">
        <span className="sr-only">Самовывоз: </span>
        {pickupWindow(item)}
      </span>
      <span className="reservation-amount flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-caption leading-snug">
        <span className="text-body font-extrabold whitespace-nowrap tabular-nums">
          {formatPrice(item.totalPrice)}
        </span>
        <ReservationStatus
          item={item}
          now={now}
        />
      </span>
      <Chevron
        size={18}
        strokeWidth={1.7}
        aria-hidden="true"
        className="reservation-arrow shrink-0 text-primary"
      />
    </Link>
  );
}
