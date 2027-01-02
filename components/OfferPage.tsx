"use client";

import styles from "./OfferPage.module.css";
import { buttonClass, textLink } from "@/components/ui/actions";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Clock3, MapPin, Package, Share2 } from "lucide-react";
import { toast } from "sonner";
import AuthDialog from "@/features/auth/AuthDialog";
import FollowButton from "@/features/customer/FollowButton";
import OfferPhoto from "./OfferPhoto";
import AnimatedNumber from "./AnimatedNumber";
import FavoriteButton from "./FavoriteButton";
import type { Offer } from "@/features/offers/model/offer";
import { catalogueReturnPath } from "@/lib/catalogue";
import { formatPrice } from "@/features/offers/model/price";
import useFavorites from "./useFavorites";
import useOfferClock from "./useOfferClock";
import { pickupStatus } from "@/lib/pickup-status";

import useDataRefresh from "./useDataRefresh";

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Almaty",
});

export default function OfferPage({
  offer,
  initialNow,
}: {
  offer: Offer;
  initialNow: number;
}) {
  useDataRefresh();
  const [favorites, toggleFavorite] = useFavorites([offer]);
  const searchParams = useSearchParams();
  const now = useOfferClock(initialNow, offer);
  const soldOut = offer.quantityLeft <= 0;
  const ended = Date.parse(offer.endsAt) <= now;
  const expired = ended || soldOut;
  const orderStatus = ended ? "Срок предложения истёк" : "Все порции разобрали";
  const unavailable = soldOut
    ? "Все порции разобрали"
    : "Предложение завершено";
  const status = pickupStatus(offer, now);
  const favorite = favorites.includes(offer.id);
  const back = catalogueReturnPath(searchParams.get("returnTo"));

  async function share() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/offers/${offer.id}`,
      );
      toast.success(`Ссылка скопирована: ${offer.title}`, {
        description: "Можно отправить её другу.",
        id: "share-offer",
      });
    } catch {
      toast.error("Не удалось скопировать ссылку", {
        description: "Скопируйте адрес страницы из браузера.",
        id: "share-offer",
      });
    }
  }
  return (
    <>
      <main
        id="main"
        className="detail-page page-container pt-7 phone:pt-2"
      >
        <nav
          className="detail-breadcrumb mb-6 flex flex-wrap items-center justify-between gap-4 phone:mb-3"
          aria-label="Навигация предложения"
        >
          <Link
            className={textLink}
            href={back}
            scroll={false}
          >
            <ArrowLeft size={18} />К предложениям
          </Link>
          <button
            className={textLink}
            onClick={() => {
              void share();
            }}
          >
            <Share2 size={17} />
            Поделиться
          </button>
        </nav>
        <div
          className={[
            "detail-layout grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]",
            "items-start gap-x-12 gap-y-8",
            "laptop:gap-x-8 phone:grid-cols-1 phone:gap-4",
          ].join(" ")}
        >
          <OfferPhoto offer={offer} />
          <div
            className={[
              "detail-summary col-start-2",
              "row-span-2 row-start-1 grid gap-4 phone:gap-3",
              "rounded-card bg-white p-8",
              "laptop:p-6 phone:col-start-1 phone:row-auto phone:p-5",
            ].join(" ")}
          >
            <h1 className="text-page leading-(--leading-heading) font-bold tracking-[-.03em] wrap-anywhere compact:text-page-compact">
              {offer.title}
            </h1>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                prefetch={false}
                href={
                  offer.restaurantId
                    ? "/restaurants/" + offer.restaurantId
                    : { pathname: "/offers", query: { q: offer.venue } }
                }
                className="detail-venue min-w-0 text-body font-semibold wrap-anywhere text-primary underline underline-offset-4"
              >
                {offer.venue}
              </Link>
              {offer.restaurantId && (
                <FollowButton
                  restaurant={offer.restaurantId}
                  returnTo={`/offers/${offer.id}`}
                  compact
                />
              )}
            </div>
            <p className="detail-location flex items-start gap-2 text-label text-muted-readable">
              <MapPin
                className="mt-[3px] shrink-0"
                size={17}
                aria-hidden="true"
              />
              <span className="min-w-0 wrap-anywhere">
                {offer.district}, Астана
              </span>
            </p>
            <div
              aria-live="polite"
              aria-atomic="true"
              className="detail-price-row flex flex-wrap items-baseline gap-x-3 gap-y-2 pt-2 tabular-nums phone:pt-0"
            >
              <strong className="text-page leading-[1.2] font-extrabold tracking-[-.03em]">
                <AnimatedNumber
                  key={offer.id}
                  value={offer.price}
                  suffix=" ₸"
                />
              </strong>
              {offer.oldPrice > offer.price && (
                <>
                  <del className="text-body text-muted-readable">
                    {formatPrice(offer.oldPrice)}
                  </del>
                  <span className="basis-full text-meta text-primary-dark">
                    Экономия {formatPrice(offer.oldPrice - offer.price)}
                  </span>
                </>
              )}
            </div>
            {offer.dynamicPricing && !expired && (
              <p className="text-label text-muted-readable">
                Цена может меняться в зависимости от времени до самовывоза и
                количества оставшихся порций.
              </p>
            )}
            <div
              role="status"
              className="detail-availability flex items-center gap-2 text-label text-primary-dark tabular-nums"
            >
              <Package
                className="shrink-0"
                size={18}
                aria-hidden="true"
              />
              <span>
                {expired
                  ? unavailable
                  : `Осталось порций: ${offer.quantityLeft}`}
              </span>
            </div>
            <section
              className={`detail-pickup-summary rounded-button bg-surface-subtle p-4 tabular-nums ${styles.detailPickupSummary}`}
              aria-labelledby="detail-pickup-title"
            >
              <h2 id="detail-pickup-title">
                <Clock3
                  size={20}
                  aria-hidden="true"
                />
                Самовывоз
              </h2>
              <p
                className={[
                  "pickup-status block text-label font-semibold text-primary-dark",
                  "data-[state=ended]:text-muted-readable",
                  "data-[state=waiting]:text-muted-readable",
                ].join(" ")}
                data-state={status.state}
              >
                {status.label}
              </p>
              <p>
                С{" "}
                <time dateTime={offer.pickupStartsAt}>
                  {dateFormat.format(new Date(offer.pickupStartsAt))}
                </time>
                <br />
                {"до "}
                <time dateTime={offer.endsAt}>
                  {dateFormat.format(new Date(offer.endsAt))}
                </time>
              </p>
              {offer.safeUntil && (
                <p className="text-label text-muted-readable">
                  Рекомендуем употребить до{" "}
                  <time dateTime={offer.safeUntil}>
                    {dateFormat.format(new Date(offer.safeUntil))}
                  </time>
                </p>
              )}
              <small>Время Астаны</small>
            </section>
            <FavoriteButton
              className={buttonClass("primary", `detail-save ${styles.save}`)}
              favorite={favorite}
              onToggle={() => toggleFavorite(offer.id)}
              label={
                favorite ? "Убрать из избранного" : "Сохранить в избранное"
              }
            >
              {favorite ? "Сохранено в избранном" : "Сохранить в избранное"}
            </FavoriteButton>
            <AuthDialog
              key={offer.id}
              offer={offer}
              unavailable={expired}
              now={now}
            />
            {expired && (
              <div
                className="detail-order-status border-t border-border pt-4 text-meta"
                role="note"
              >
                <strong className="mb-2 block font-semibold">
                  {orderStatus}
                </strong>
                <p className="text-muted-readable">
                  Это блюдо больше недоступно для самовывоза.
                </p>
                <Link
                  href={back}
                  className={textLink}
                >
                  Выбрать другое предложение
                </Link>
              </div>
            )}
          </div>
          <div
            className={`detail-information col-start-1 row-start-2 grid gap-8 phone:row-auto phone:gap-6 ${styles.detailInformation}`}
          >
            <section aria-labelledby="collection-title">
              <h2 id="collection-title">Где и как забрать</h2>
              <p className="detail-address min-w-0 text-value font-bold wrap-anywhere">
                {offer.address}
              </p>
              <p>{offer.district}, Астана</p>
              <p>{offer.pickupInstructions}</p>
              {!offer.managed && (
                <p className="demo-note text-label leading-(--leading-meta) text-muted-readable">
                  Адрес и правила выдачи приведены для примера и не подтверждены
                  заведением.
                </p>
              )}
            </section>
            <section aria-labelledby="allergens-title">
              <h2 id="allergens-title">Аллергены</h2>
              <ul className="allergen-list mb-5 flex list-none flex-wrap gap-2 p-0">
                {offer.allergens.map((allergen) => (
                  <li
                    className="min-w-0 rounded-pill border border-border px-3 py-1.5 text-meta wrap-anywhere"
                    key={allergen}
                  >
                    {allergen}
                  </li>
                ))}
              </ul>
              <p className="demo-note text-label leading-(--leading-meta) text-muted-readable">
                {!offer.managed && "Состав указан для демонстрации. "}
                Перед покупкой уточните состав у заведения.
              </p>
              <Link
                href="/offers"
                className={textLink}
              >
                {"Посмотреть другие предложения "}
                <ArrowLeft
                  className="arrow-forward rotate-180"
                  size={16}
                />
              </Link>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
