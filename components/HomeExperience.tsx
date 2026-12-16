"use client";

import { createContext, use, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { buttonClass } from "@/components/ui/actions";
import useCatalogue, {
  type HomeSnapshot,
} from "@/features/catalogue/api/useCatalogue";
import {
  availability,
  featuredOffers,
  type Offer,
} from "@/features/offers/model/offer";
import FeaturedOffers from "./FeaturedOffers";
import CategoryRow from "./CategoryRow";
import OfferStrip from "./OfferStrip";
import useFavorites from "./useFavorites";
import useOfferClock from "./useOfferClock";

const HomeContext = createContext<ReturnType<
  typeof useCatalogue<HomeSnapshot>
> | null>(null);
const emptyOffers: Offer[] = [];

export default function HomeExperience({
  initialPage,
  children,
}: {
  initialPage: HomeSnapshot;
  children: ReactNode;
}) {
  const catalogue = useCatalogue(null, null, initialPage);
  return <HomeContext value={catalogue}>{children}</HomeContext>;
}

// Only the two offer sections suspend. Search and informational content remain live.
function useHomeOffers(countdown = false) {
  const catalogue = use(HomeContext);
  if (!catalogue) throw new Error("Missing home catalogue");
  const { data, refreshError, refreshing, retry } = catalogue;
  const page = "then" in data ? use(data) : data;
  const offers = page?.items ?? emptyOffers;
  const [favoriteIds, onFavorite] = useFavorites(offers);
  const referenceNow = useOfferClock(page?.initialNow ?? 0, offers, countdown);
  return {
    page,
    offers,
    favoriteIds,
    onFavorite,
    referenceNow,
    refreshError,
    refreshing,
    retry,
  };
}

export function HomeFeatured() {
  const { page, offers, referenceNow, favoriteIds, onFavorite, refreshError } =
    useHomeOffers(true);
  return (
    <FeaturedOffers
      offers={featuredOffers(offers, referenceNow)}
      failed={!page || !!refreshError}
      referenceNow={referenceNow}
      favoriteIds={favoriteIds}
      onFavorite={onFavorite}
    />
  );
}

export function HomeCollection() {
  const router = useRouter();
  const {
    page,
    offers,
    referenceNow,
    favoriteIds,
    onFavorite,
    refreshError,
    refreshing,
    retry,
  } = useHomeOffers();
  if (!page) {
    return (
      <section
        className="page-container my-8 grid justify-items-center gap-4 text-center"
        aria-labelledby="api-error-title"
      >
        <h2 id="api-error-title">Не удалось загрузить предложения</h2>
        <p role="alert">
          {refreshError || "Сервис временно недоступен. Попробуйте ещё раз."}
        </p>
        <button
          className={buttonClass()}
          disabled={refreshing}
          onClick={retry}
        >
          {refreshing ? "Загружаем…" : "Повторить загрузку"}
        </button>
      </section>
    );
  }
  const available = offers
    .filter((offer) => availability(offer, referenceNow) === "available")
    .slice(0, 3);

  return (
    <>
      {refreshError && (
        <div
          className="page-container mt-4 flex flex-wrap items-center gap-3 text-label"
          role="status"
        >
          <p>Цены и остатки могли измениться. {refreshError}</p>
          <button
            className={buttonClass()}
            disabled={refreshing}
            onClick={retry}
          >
            Повторить
          </button>
        </div>
      )}
      <CategoryRow
        counts={page.categoryCounts}
        offers={available}
        selected="all"
        onSelect={(category) =>
          router.push(
            category === "all" ? "/offers" : `/offers?category=${category}`,
          )
        }
      />
      <OfferStrip
        offers={available}
        referenceNow={referenceNow}
        favoriteIds={favoriteIds}
        onFavorite={onFavorite}
      />
    </>
  );
}
