"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import useCarousel from "./useCarousel";
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  MapPin,
  Pause,
  Play,
  ShoppingBasket,
} from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import { discountPercent, formatPrice } from "@/features/offers/model/price";
import { portionLabel } from "@/features/offers/model/portions";
import OfferImage from "./OfferImage";
import FavoriteButton from "./FavoriteButton";
import styles from "./Hero.module.css";

export type FeaturedProps = {
  offers: Offer[];
  failed: boolean;
  referenceNow: number;
  favoriteIds: string[];
  onFavorite: (id: string) => void;
};

function remainingTime(endsAt: string, now: number) {
  const minutes = Math.ceil((Date.parse(endsAt) - now) / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  return [
    days && `${days} д`,
    hours % 24 && `${hours % 24} ч`,
    minutes % 60 && `${minutes % 60} мин`,
  ]
    .filter(Boolean)
    .join(" ");
}

function FeaturedCard({
  offer,
  favorite,
  onFavorite,
  now,
  eager,
}: {
  offer: Offer;
  favorite: boolean;
  onFavorite: () => void;
  now: number;
  eager: boolean;
}) {
  // Keep visited photos mounted for the outgoing crossfade. Hidden slides
  // overlap the viewport, so loading="lazy" alone would request every photo.
  const [loadedPath, setLoadedPath] = useState("");
  const discount = discountPercent(offer.price, offer.oldPrice);
  const href = `/offers/${offer.id}`;
  const location =
    offer.userDistanceKm === undefined
      ? offer.district
      : `${offer.userDistanceKm.toLocaleString("ru-RU", { maximumFractionDigits: 1 })} км`;
  return (
    <article className={styles.card}>
      <div className={styles.photo}>
        <Link
          prefetch={false}
          href={href}
          aria-label={`Открыть блюдо: ${offer.title}`}
        >
          {(eager || loadedPath === offer.image) && (
            <OfferImage
              key={offer.image}
              loading="eager"
              onLoad={() => setLoadedPath(offer.image)}
              path={offer.image}
              alt={
                offer.imageIsIllustration
                  ? "Иллюстрация категории"
                  : offer.title
              }
              fill
              sizes="(max-width: 1023px) 30vw, (max-width: 1360px) 24vw, 310px"
            />
          )}
        </Link>
        {discount > 0 && <span className={styles.badge}>−{discount}%</span>}
        <FavoriteButton
          className={styles.favorite}
          favorite={favorite}
          onToggle={onFavorite}
          label={`${favorite ? "Убрать из избранного" : "Добавить в избранное"}: ${offer.title}`}
        />
      </div>
      <div className={styles.details}>
        <h2>
          <Link
            prefetch={false}
            href={href}
          >
            {offer.title}
          </Link>
        </h2>
        <p>
          {offer.venue}
          {" · "}
          <MapPin
            size={14}
            aria-hidden="true"
          />{" "}
          {location}
        </p>
      </div>
      <div className={`tabular-nums ${styles.facts}`}>
        <span>
          <ShoppingBasket
            size={19}
            aria-hidden="true"
          />
          {portionLabel(offer.quantityLeft)}
        </span>
        <div>
          <strong>{formatPrice(offer.price)}</strong>
          {offer.oldPrice > offer.price && (
            <del>{formatPrice(offer.oldPrice)}</del>
          )}
        </div>
      </div>
      <div
        className={styles.timer}
        role="timer"
      >
        <Clock3
          size={18}
          aria-hidden="true"
        />
        Осталось {remainingTime(offer.endsAt, now)}
      </div>
      <Link
        className={styles.open}
        prefetch={false}
        href={href}
      >
        <ShoppingBasket
          size={19}
          aria-hidden="true"
        />
        Подробнее о блюде
      </Link>
    </article>
  );
}

export default function FeaturedOffers(props: FeaturedProps) {
  const { offers, failed } = props;
  if (!offers.length)
    return (
      <div className={styles.empty}>
        <ShoppingBasket
          size={36}
          aria-hidden="true"
        />
        <h2>
          {failed ? "Не удалось обновить предложения" : "Пока всё разобрали"}
        </h2>
        {!failed && <p>Новые предложения появятся здесь.</p>}
        <Link
          className={styles.open}
          href="/offers"
        >
          Открыть каталог
        </Link>
      </div>
    );
  return <Carousel {...props} />;
}

function Carousel({
  offers,
  referenceNow,
  favoriteIds,
  onFavorite,
}: FeaturedProps) {
  const count = offers.length;
  const carousel = useCarousel(count, 5000);
  const { index, select } = carousel;
  const previous = useRef<HTMLButtonElement>(null);

  return (
    <section
      className={styles.carousel}
      aria-label="Предложения дня"
      aria-roledescription="Карусель"
      {...carousel.interactions}
      onKeyDown={(event) => {
        carousel.setFocused(true);
        if (
          count < 2 ||
          (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
        )
          return;
        event.preventDefault();
        if (
          event.target instanceof Element &&
          event.target.closest("article")
        ) {
          previous.current?.focus({ preventScroll: true });
        }
        select(index + (event.key === "ArrowLeft" ? -1 : 1));
      }}
    >
      <div
        className={styles.viewport}
        {...carousel.swipe}
      >
        <div
          className={styles.track}
          data-direction={carousel.direction}
        >
          {offers.map((offer, i) => (
            <div
              className={`min-w-0 ${styles.slide}`}
              key={offer.id}
              inert={index !== i}
              aria-hidden={index !== i}
            >
              <FeaturedCard
                offer={offer}
                now={referenceNow}
                eager={
                  index === i || (carousel.playing && (index + 1) % count === i)
                }
                favorite={favoriteIds.includes(offer.id)}
                onFavorite={() => onFavorite(offer.id)}
              />
            </div>
          ))}
        </div>
      </div>
      {count > 1 && (
        <div className={`flex items-center justify-end ${styles.controls}`}>
          {!carousel.reduced && (
            <button
              type="button"
              className={styles.pause}
              aria-label={
                carousel.paused
                  ? "Возобновить автопрокрутку"
                  : "Приостановить автопрокрутку"
              }
              onClick={carousel.toggle}
            >
              {carousel.paused ? (
                <Play
                  size={17}
                  aria-hidden="true"
                />
              ) : (
                <Pause
                  size={17}
                  aria-hidden="true"
                />
              )}
            </button>
          )}
          <button
            ref={previous}
            className={styles.arrow}
            aria-label="Предыдущее блюдо"
            onClick={() => select(index - 1)}
          >
            <ArrowLeft size={21} />
          </button>
          {offers.map((offer, i) => (
            <button
              className={styles.dot}
              key={offer.id}
              aria-label={`Показать блюдо ${i + 1}: ${offer.title}`}
              aria-current={index === i ? "true" : undefined}
              onClick={() => select(i)}
            />
          ))}
          <button
            className={styles.arrow}
            aria-label="Следующее блюдо"
            onClick={() => select(index + 1)}
          >
            <ArrowRight size={21} />
          </button>
          <span
            className="sr-only"
            aria-live={carousel.playing ? "off" : "polite"}
          >
            {offers[index].title}
          </span>
        </div>
      )}
    </section>
  );
}
