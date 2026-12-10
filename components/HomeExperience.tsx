"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, X } from "lucide-react";
import { type OfferSort } from "@/features/offers/model/offer";
import Hero from "./Hero";
import CategoryRow from "./CategoryRow";
import OfferStrip from "./OfferStrip";
import HowItWorks from "./HowItWorks";
import BusinessBanner from "./BusinessBanner";
import useFavorites from "./useFavorites";
import useOfferClock from "./useOfferClock";
import useSearchHistory from "./useSearchHistory";
import useCatalogue from "@/features/catalogue/api/useCatalogue";
import type { OfferPageData } from "@/features/offers/api/decoder";

export default function HomeExperience({ initialPage, initialNow }: { initialPage: OfferPageData; initialNow: number }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { remember } = useSearchHistory();
  const [sort, setSort] = useState<OfferSort>("recommended");
  const { data, loading, refreshing, error, retry } = useCatalogue(`page=0&size=6${sort === "recommended" ? "" : `&sort=${sort}`}`, "page=0&size=6", initialPage);
  const offers = data.items;
  const [favorites, favorite] = useFavorites(offers);
  const [businessOpen, setBusinessOpen] = useState(false);
  const now = useOfferClock(initialNow, offers);
  const available = offers.filter(offer => Date.parse(offer.endsAt) > now && offer.quantityLeft > 0);
  const returnFocus = useRef<HTMLElement | null>(null);
  const featured = available;
  return <>
    <main id="main" aria-busy={loading || refreshing}>
      <Hero query={query} onQueryChange={setQuery} onSearch={() => { remember(query); router.push(`/offers${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`); }} />
      <CategoryRow counts={data.categoryCounts} offers={available} selected="all" onSelect={category => router.push(`/offers${category === "all" ? "" : `?category=${category}`}`)} />
      {loading ? <p role="status" className="page-container">Обновляем предложения…</p> : error ? <div className="page-container" role="alert"><p>Не удалось загрузить предложения. {error}</p><button className="button button-primary" onClick={retry}>Повторить</button></div> : <OfferStrip offers={featured.slice(0, 6)} referenceNow={now} totalCount={data.totalElements} sort={sort} onSort={setSort} favoriteIds={favorites} onFavorite={favorite} />}
      <HowItWorks /><BusinessBanner onPartner={() => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setBusinessOpen(true); }} />
    </main>
    <Dialog.Root open={businessOpen} onOpenChange={setBusinessOpen}><Dialog.Portal><Dialog.Overlay className="filter-overlay" /><Dialog.Content className="business-dialog" onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus(); }}>
      <Dialog.Close className="dialog-close icon-button" aria-label="Закрыть окно"><X size={20} /></Dialog.Close>
      <Dialog.Title>Подключение заведений</Dialog.Title><Dialog.Description>Сейчас мы не принимаем заявки на подключение. Оставлять контактные данные не нужно.</Dialog.Description>
      <a href="#how-title" className="button button-primary" onClick={() => { returnFocus.current = document.getElementById("how-title"); setBusinessOpen(false); }}>Как работает DamTap <ArrowRight size={16} /></a>
    </Dialog.Content></Dialog.Portal></Dialog.Root>
  </>;
}
