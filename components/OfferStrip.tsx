"use client";

import Link from "next/link";
import useEmblaCarousel from "embla-carousel-react";
import { useReducedMotion } from "motion/react";
import { ArrowDownUp, ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Offer, OfferSort } from "@/data/offers";
import { sortOptions } from "@/lib/catalogue";
import OfferCard from "./OfferCard";
import SelectControl from "./SelectControl";
import RefreshDemoButton from "./RefreshDemoButton";

const mobileQuery = "(max-width: 767px)";
const subscribeMobile = (notify: () => void) => {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};
const getMobileSnapshot = () => window.matchMedia(mobileQuery).matches;
const getServerSnapshot = () => false;

type Props = { offers: Offer[]; referenceNow: number; totalCount: number; sort: OfferSort; onSort: (sort: OfferSort) => void; favoriteIds: string[]; onFavorite: (id: string) => void };
export default function OfferStrip({ offers, referenceNow, totalCount, sort, onSort, favoriteIds, onFavorite }: Props) {
  const mobile = useSyncExternalStore(subscribeMobile, getMobileSnapshot, getServerSnapshot);
  const reducedMotion = useReducedMotion();
  const [viewport, carousel] = useEmblaCarousel({ active: false, breakpoints: { "(min-width: 768px)": { active: true } }, align: "start", containScroll: "trimSnaps", loop: false, duration: reducedMotion ? 0 : 25 });
  const [navigation, setNavigation] = useState({ selected: 0, count: 0, previous: false, next: false });
  const offerIds = offers.map(offer => offer.id).join(",");
  useEffect(() => {
    if (!carousel) return;
    const sync = () => setNavigation({ selected: carousel.selectedScrollSnap(), count: carousel.scrollSnapList().length, previous: carousel.canScrollPrev(), next: carousel.canScrollNext() });
    sync();
    carousel.on("select", sync).on("reInit", sync);
    return () => { carousel.off("select", sync).off("reInit", sync); };
  }, [carousel]);
  useEffect(() => { carousel?.scrollTo(0, true); }, [carousel, offerIds]);
  return <section className="offer-section page-container" id="offers" aria-labelledby="offers-title" aria-roledescription={mobile ? undefined : "карусель"}>
    <div className="section-heading"><h2 id="offers-title">Вкусное рядом</h2><Link className="text-link" href={`/offers${sort === "recommended" ? "" : `?sort=${sort}`}`}>Смотреть все<ArrowRight size={18} /></Link></div>
    {offers.length > 0 ? <div className="offer-toolbar"><p className="filter-status">Показано: {offers.length} из {totalCount}</p><div className="offer-sort"><SelectControl label="Сортировка" value={sort} onValueChange={onSort} options={sortOptions} icon={<ArrowDownUp size={16} />} /></div></div> : <div className="demo-recovery"><p className="demo-note">Этот демо-набор закончился. Обновите каталог, чтобы снова увидеть предложения.</p><RefreshDemoButton /></div>}
    {offers.length > 0 && <p className="demo-note home-demo-note">Демо-предложения: цены и наличие не подтверждены.</p>}
    <div className="offer-carousel-viewport" ref={viewport} tabIndex={mobile ? undefined : 0} aria-label={mobile ? "Предложения рядом" : "Лента предложений. Используйте стрелки влево и вправо"} onKeyDown={event => {
      if (mobile || event.target !== event.currentTarget) return;
      if (event.key === "ArrowLeft") { event.preventDefault(); carousel?.scrollPrev(!!reducedMotion); }
      if (event.key === "ArrowRight") { event.preventDefault(); carousel?.scrollNext(!!reducedMotion); }
      if (event.key === "Home") { event.preventDefault(); carousel?.scrollTo(0, !!reducedMotion); }
      if (event.key === "End") { event.preventDefault(); carousel?.scrollTo(navigation.count - 1, !!reducedMotion); }
    }}>
      <div className="offer-carousel-track">{offers.map((offer, index) => <div className="offer-slide" key={offer.id} role="group" aria-roledescription={mobile ? undefined : "слайд"} aria-label={`${index + 1} из ${offers.length}`}><OfferCard offer={offer} referenceNow={referenceNow} favorite={favoriteIds.includes(offer.id)} onFavorite={() => onFavorite(offer.id)} /></div>)}</div>
    </div>
    {!mobile && navigation.count > 1 && <div className="carousel-navigation"><div className="carousel-dots" aria-label="Позиции ленты">{Array.from({ length: navigation.count }, (_, index) => <button key={index} aria-label={`Позиция ${index + 1}`} aria-current={navigation.selected === index ? "true" : undefined} onClick={() => carousel?.scrollTo(index, !!reducedMotion)}><span /></button>)}</div><span className="carousel-position" aria-live="polite">{navigation.selected + 1} / {navigation.count}</span><div className="strip-controls"><button className="strip-arrow" disabled={!navigation.previous} aria-label="Предыдущие предложения" onClick={() => carousel?.scrollPrev(!!reducedMotion)}><ArrowLeft size={18} /></button><button className="strip-arrow" disabled={!navigation.next} aria-label="Следующие предложения" onClick={() => carousel?.scrollNext(!!reducedMotion)}><ArrowRight size={18} /></button></div></div>}
    {totalCount > offers.length && <div className="offer-catalogue-action"><p>Больше вкусов — в каталоге</p><Link className="button button-primary" href={`/offers${sort === "recommended" ? "" : `?sort=${sort}`}`}>Открыть каталог<ArrowRight size={18} aria-hidden="true" /></Link></div>}
  </section>;
}
