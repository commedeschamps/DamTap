"use client";

import overlay from "./ui/Overlay.module.css";
import styles from "./HomeExperience.module.css";
import { buttonClass, iconButton } from "@/components/ui/actions";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, X } from "lucide-react";
import Hero from "./Hero";
import HeroSearch from "./HeroSearch";
import CategoryRow from "./CategoryRow";
import OfferStrip from "./OfferStrip";
import HowItWorks from "./HowItWorks";
import BusinessBanner from "./BusinessBanner";
import useFavorites from "./useFavorites";
import useOfferClock from "./useOfferClock";
import useSearchHistory from "./useSearchHistory";
import useCatalogue from "@/features/catalogue/api/useCatalogue";
import { availability, featuredOffers } from "@/features/offers/model/offer";
import type { OfferPageData } from "@/features/offers/api/decoder";

export default function HomeExperience({
  initialPage,
  initialNow,
}: {
  initialPage: OfferPageData;
  initialNow: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { remember } = useSearchHistory();
  const { data, loading, refreshing, error, retry } = useCatalogue(
    null,
    null,
    initialPage,
  );
  const offers = data.items;
  const [favorites, favorite] = useFavorites(offers);
  const [businessOpen, setBusinessOpen] = useState(false);
  const now = useOfferClock(initialNow, offers, true);
  const available = useMemo(
    () =>
      offers
        .filter((offer) => availability(offer, now) === "available")
        .slice(0, 6),
    [offers, now],
  );
  const featured = useMemo(() => featuredOffers(offers, now), [offers, now]);
  const returnFocus = useRef<HTMLElement | null>(null);
  return (
    <>
      <main
        id="main"
        aria-busy={loading || refreshing}
      >
        <Hero
          offers={error ? [] : featured}
          failed={!!error}
          referenceNow={now}
          favoriteIds={favorites}
          onFavorite={favorite}
        />
        <HeroSearch
          query={query}
          onQueryChange={setQuery}
          onSearch={() => {
            remember(query);
            router.push(
              `/offers${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`,
            );
          }}
        />
        <CategoryRow
          counts={data.categoryCounts}
          offers={available}
          selected="all"
          onSelect={(category) =>
            router.push(
              `/offers${category === "all" ? "" : `?category=${category}`}`,
            )
          }
        />
        {loading ? (
          <p
            role="status"
            className="page-container"
          >
            Обновляем предложения…
          </p>
        ) : error ? (
          <div
            className="page-container"
            role="alert"
          >
            <p>Не удалось загрузить предложения. {error}</p>
            <button
              className={buttonClass()}
              onClick={retry}
            >
              Повторить
            </button>
          </div>
        ) : (
          <OfferStrip
            offers={available}
            referenceNow={now}
            favoriteIds={favorites}
            onFavorite={favorite}
          />
        )}
        <HowItWorks />
        <BusinessBanner
          onPartner={() => {
            returnFocus.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
            setBusinessOpen(true);
          }}
        />
      </main>
      <Dialog.Root
        open={businessOpen}
        onOpenChange={setBusinessOpen}
      >
        <Dialog.Portal>
          <Dialog.Overlay
            className={`filter-overlay ${overlay.filterOverlay}`}
          />
          <Dialog.Content
            className={`business-dialog ${styles.businessDialog}`}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              returnFocus.current?.focus();
            }}
          >
            <Dialog.Close
              className={`dialog-close ${styles.dialogClose} ${iconButton}`}
              aria-label="Закрыть окно"
            >
              <X size={20} />
            </Dialog.Close>
            <Dialog.Title>Подключение заведений</Dialog.Title>
            <Dialog.Description>
              Сейчас мы не принимаем заявки на подключение. Оставлять контактные
              данные не нужно.
            </Dialog.Description>
            <a
              href="#how-title"
              className={buttonClass()}
              onClick={() => {
                returnFocus.current = document.getElementById("how-title");
                setBusinessOpen(false);
              }}
            >
              Как работает DamTap <ArrowRight size={16} />
            </a>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
