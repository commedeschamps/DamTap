"use client";

import styles from "./OfferCard.module.css";
import { DiscountBadge, ImageCaption } from "./OfferLabels";
import OfferImage from "./OfferImage";
import { discountPercent, formatPrice } from "@/features/offers/model/price";
import Link from "next/link";
import { ArrowUpRight, Clock3, Store } from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import FavoriteButton from "./FavoriteButton";
import { pickupLabel } from "@/lib/pickup-time";
import { rememberOfferNavigation } from "@/lib/catalogue-scroll";

const portionPlural = new Intl.PluralRules("ru");
const portionWords: Record<string, string> = { one: "порция", few: "порции" };

export function portionLabel(quantity: number) {
  return `${quantity} ${portionWords[portionPlural.select(quantity)] ?? "порций"}`;
}

// Keep these slots aligned with the breakpoint grids in Catalogue and OfferStrip.
const catalogueSizes = [
  "(max-width: 639px) calc(100vw - 32px)",
  "(max-width: 767px) calc(50vw - 24px)",
  "(max-width: 1023px) calc(50vw - 32px)",
  "(max-width: 1199px) calc(50vw - 188px)",
  "(max-width: 1359px) calc(33.34vw - 130px)",
  "323px",
].join(", ");

const homeSizes = [
  "(max-width: 767px) calc(100vw - 32px)",
  "(max-width: 1023px) calc(50vw - 32px)",
  "(max-width: 1359px) calc(33.34vw - 42px)",
  "411px",
].join(", ");

const distance = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

type Props = {
  catalogue?: boolean;
  offer: Offer;
  referenceNow: number;
  favorite: boolean;
  onFavorite: () => void;
  href?: string;
};

export default function OfferCard({
  catalogue = false,
  offer,
  referenceNow,
  favorite,
  onFavorite,
  href = `/offers/${offer.id}`,
}: Props) {
  const discount = discountPercent(offer.price, offer.oldPrice);
  const pickup = pickupLabel(offer.pickupStartsAt, offer.endsAt, referenceNow);
  const low = offer.quantityLeft <= 2;
  return (
    <article
      className={[
        "offer-card relative",
        catalogue
          ? "row-span-6 grid grid-rows-subgrid shadow-search"
          : "flex flex-col",
        "w-full min-w-0 snap-start",
        "rounded-card bg-white transition-shadow duration-(--motion-control)",
        "ease-(--ease-out) focus-within:shadow-card-hover",
        "hover:shadow-card-hover",
        styles.offerCard,
      ].join(" ")}
      id={`offer-${offer.id}`}
    >
      <div
        className={[
          "offer-image",
          styles.offerImage,
          "relative",
          catalogue
            ? "aspect-[5/2] w-full rounded-b-small single-column:aspect-[2/1]"
            : "aspect-4/3",
          "shrink-0 overflow-hidden",
          "rounded-t-card bg-surface-subtle",
          offer.imageIsIllustration ? "offer-image-illustration" : "",
        ].join(" ")}
      >
        <Link
          className={`offer-image-link absolute inset-0 block ${styles.offerImageLink}`}
          href={href}
          onClick={(event) => rememberOfferNavigation(offer.id, event)}
          aria-label={`Подробнее: ${offer.title}`}
        >
          <OfferImage
            key={offer.image}
            path={offer.image}
            alt={
              offer.imageIsIllustration
                ? "Иллюстрация категории продуктов"
                : offer.title
            }
            fill
            sizes={catalogue ? catalogueSizes : homeSizes}
          />
        </Link>
        {discount > 0 && <DiscountBadge discount={discount} />}
        <FavoriteButton
          className={[
            "offer-favorite absolute top-3 right-3 z-2 grid size-control",
            "place-items-center rounded-pill bg-white",
            "text-primary-dark hover:bg-green-soft",
            "aria-pressed:bg-primary aria-pressed:text-white",
          ].join(" ")}
          favorite={favorite}
          onToggle={onFavorite}
          label={`${favorite ? "Убрать из избранного" : "Добавить в избранное"}: ${offer.title}`}
          hint={favorite ? "Убрать из избранного" : "Сохранить на потом"}
        />
        {offer.imageIsIllustration && <ImageCaption>Иллюстрация</ImageCaption>}
      </div>
      <div
        className={
          catalogue
            ? "offer-body contents [&>*]:mx-3.5"
            : "offer-body flex min-w-0 flex-1 flex-col p-4"
        }
      >
        <h3
          className={
            catalogue
              ? "mt-2 text-label leading-snug font-extrabold text-pretty wrap-anywhere phone:text-body"
              : "text-card leading-(--leading-ui) font-bold tracking-[-.015em] text-pretty wrap-anywhere phone:text-body"
          }
        >
          <Link
            className="block underline-offset-4 hover:text-primary-dark hover:underline"
            href={href}
            onClick={(event) => rememberOfferNavigation(offer.id, event)}
          >
            {offer.title}
          </Link>
        </h3>
        <div
          className={
            catalogue ? "card-price-row my-1" : "card-price-row mt-2 mb-3"
          }
        >
          <div className="prices flex flex-wrap items-baseline gap-2 tabular-nums">
            <strong
              className={[
                "text-price leading-[1.2] tracking-tight whitespace-nowrap",
                catalogue
                  ? "font-extrabold text-primary"
                  : "font-bold text-primary-dark",
              ].join(" ")}
            >
              {formatPrice(offer.price)}
            </strong>
            {offer.oldPrice > offer.price && (
              <del
                className={`whitespace-nowrap text-muted-readable ${catalogue ? "text-caption" : "text-label"}`}
              >
                {formatPrice(offer.oldPrice)}
              </del>
            )}
          </div>
        </div>
        <p
          className={`venue leading-(--leading-meta) wrap-anywhere text-muted-readable ${catalogue ? "text-caption font-medium" : "text-label"}`}
        >
          {catalogue && (
            <Store
              aria-hidden="true"
              size={14}
              className="mr-1.5 inline-block align-[-2px] text-text"
            />
          )}
          {offer.venue}
          {" · "}
          <span className="card-location">{offer.district}</span>
          {offer.userDistanceKm !== undefined && (
            <span className="card-distance">
              {" · "}
              {distance.format(offer.userDistanceKm)} км
            </span>
          )}
        </p>
        <p
          className={[
            "card-pickup flex items-start",
            "leading-(--leading-meta) font-semibold text-success",
            catalogue
              ? "mt-1 mb-2 gap-1.5 text-meta"
              : "mt-3 mb-4 gap-2 text-label",
          ].join(" ")}
        >
          <Clock3
            className="mt-[3px] shrink-0"
            size={catalogue ? 14 : 16}
            aria-hidden="true"
          />
          {offer.quantityLeft > 0 ? pickup : "Порции закончились"}
        </p>
        <div
          className={`offer-bottom mt-auto flex flex-wrap items-center justify-between gap-1 ${catalogue ? "pb-2" : "border-t border-border pt-3"}`}
        >
          <span
            className={[
              "card-stock tabular-nums",
              catalogue ? "text-meta" : "text-label",
              "text-muted-readable data-[low=true]:font-semibold",
              "data-[low=true]:text-warning",
            ].join(" ")}
            data-low={low}
          >
            {low && offer.quantityLeft > 0 ? "Осталось " : ""}
            {portionLabel(offer.quantityLeft)}
          </span>
          <Link
            href={href}
            className={[
              "offer-open inline-flex items-center justify-center gap-1",
              "rounded-button bg-green-soft",
              "font-semibold text-primary-dark",
              "transition-[background-color,color,scale]",
              "duration-(--motion-fast) ease-(--ease-out)",
              "motion-safe:active:scale-[0.98]",
              "hover:bg-primary-dark hover:text-white",
              catalogue
                ? "min-h-9 px-3 text-meta pointer-coarse:min-h-control"
                : "min-h-control p-2 text-label",
            ].join(" ")}
            aria-label={`Подробнее о предложении: ${offer.title}`}
            onClick={(event) => rememberOfferNavigation(offer.id, event)}
          >
            Подробнее
            <ArrowUpRight
              className="shrink-0"
              size={16}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </article>
  );
}
