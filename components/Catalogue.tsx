"use client";

import { OfferSkeleton } from "./OffersLoading";
import { useEffect } from "react";
import CataloguePagination from "./CataloguePagination";
import { boundedPage } from "@/features/catalogue/model/pagination";
import Link from "next/link";
import Image from "next/image";
import favoritesArt from "@/public/images/mascot-favorites.webp";
import { useQueryStates } from "nuqs";
import { AnimatePresence, motion } from "motion/react";
import { layoutTransition } from "@/lib/motion";
import { ArrowDownUp, Heart, LayoutGrid, Map, MapPin, SearchX } from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import { catalogueParsers } from "@/lib/search-params";
import { catalogueCategories, catalogueEmptyState, PRICE_LIMIT, sortOptions, type CatalogueFilters } from "@/lib/catalogue";
import CatalogueFilterPanel from "./CatalogueFilters";
import useGeolocation from "@/features/catalogue/api/useGeolocation";
import CatalogueCategories from "./CatalogueCategories";
import OfferSearch from "./OfferSearch";
import SelectControl from "./SelectControl";
import AnimatedNumber from "./AnimatedNumber";
import Hint from "./Hint";
import CatalogueCard from "./CatalogueCard";
import FilterChip from "./FilterChip";
import useFavorites from "./useFavorites";
import useOfferClock from "./useOfferClock";
import FavoritesArchive from "./FavoritesArchive";
import useCatalogue from "@/features/catalogue/api/useCatalogue";
import { catalogueQuery } from "@/features/catalogue/api/query";
import { normalizePriceRange } from "@/features/catalogue/model/filters";
import type { OfferPageData } from "@/features/offers/api/decoder";

export default function Catalogue({ initialPage, initialQuery, initialNow }: { initialPage: OfferPageData; initialQuery: string; initialNow: number }) {
  const [urlFilters, setFilters] = useQueryStates(catalogueParsers, { history: "push", shallow: true });
  const filters = { ...urlFilters, radius: [1, 3, 5].includes(urlFilters.radius) ? urlFilters.radius : 3, sort: !urlFilters.nearby && urlFilters.sort === "distance" ? "recommended" as const : urlFilters.sort, ...normalizePriceRange(urlFilters.min, urlFilters.max) };
  const [favorites, toggleFavorite] = useFavorites(initialPage.items);
  const geolocation = useGeolocation(filters.nearby);
  const locationRequired = filters.nearby && !geolocation.point;
  const firstFavorite = filters.favorites && favorites.length === 0;
  const query = catalogueQuery(filters, favorites.slice(0, 100));
  const { data, loading, refreshing, error, retry } = useCatalogue(query, initialQuery, initialPage, filters.nearby ? geolocation.point : null, !locationRequired);
  const safePage = boundedPage(filters.page, data.totalElements, data.size);
  useEffect(() => {
    if (!locationRequired && !loading && !error && filters.page !== safePage) {
      void setFilters({ page: safePage }, { history: "replace" });
    }
  }, [locationRequired, loading, error, filters.page, safePage, setFilters]);
  const offers = data.items;
  const now = useOfferClock(initialNow, offers);
  const available = offers.filter(offer => Date.parse(offer.endsAt) > now && offer.quantityLeft > 0);
  const results = available;
  const suggestions: Offer[] = []; // No suggestions from a partial page; server search is authoritative.
  const empty = catalogueEmptyState(offers, filters, favorites, now);
  const hasSearchFilters = filters.category !== "all" || !!filters.district || filters.min > 0 || filters.max !== PRICE_LIMIT || filters.favorites || filters.soon || filters.now || filters.nearby;
  const changePage = (page: number) => {
    void setFilters({ page });
    const heading = document.getElementById("catalogue-results-title");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start", behavior: "instant" });
  };
  const update = (value: Partial<CatalogueFilters>) => {
    const { category, ...rest } = value;
    if (category === undefined) { void setFilters({ ...rest, page: 0 }); return; }
    const parsedCategory = catalogueParsers.category.parse(category);
    if (parsedCategory !== null) void setFilters({ ...rest, category: parsedCategory, page: 0 });
  };
  const reset = () => { geolocation.clear(); void setFilters({ page: null, q: null, category: null, district: null, min: null, max: null, now: null, sort: null, nearby: null, radius: null, favorites: null, soon: null }); };
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category !== "all") params.set("category", filters.category);
  if (filters.district) params.set("district", filters.district);
  if (filters.nearby) { params.set("nearby", "true"); if (filters.radius !== 3) params.set("radius", String(filters.radius)); }
  if (filters.min > 0) params.set("min", String(filters.min));
  if (filters.now) params.set("now", "true");
  if (filters.max !== PRICE_LIMIT) params.set("max", String(filters.max));
  if (filters.sort !== "recommended") params.set("sort", filters.sort);
  if (filters.favorites) params.set("favorites", "true");
  if (filters.soon) params.set("soon", "true");
  if (filters.view !== "list") params.set("view", filters.view);
  if (filters.page > 0) params.set("page", String(filters.page));
  const returnTo = `/offers${params.size ? `?${params}` : ""}`;
  const hrefFor = (offer: Offer) => `/offers/${offer.id}?returnTo=${encodeURIComponent(returnTo)}`;
  const chips = [
    ...(filters.q ? [{ key: "q", label: `Поиск: ${filters.q}`, clear: () => update({ q: "" }) }] : []),
    ...(filters.category !== "all" ? [{ key: "category", label: catalogueCategories.find(item => item.id === filters.category)?.label ?? filters.category, clear: () => update({ category: "all" }) }] : []),
    ...(filters.district ? [{ key: "district", label: filters.district, clear: () => update({ district: "" }) }] : []),
    ...(filters.min > 0 || filters.max !== PRICE_LIMIT ? [{ key: "price", label: `${filters.min > 0 ? `От ${filters.min.toLocaleString("ru-RU")} ₸` : ""}${filters.min > 0 && filters.max !== PRICE_LIMIT ? " · " : ""}${filters.max !== PRICE_LIMIT ? `До ${filters.max.toLocaleString("ru-RU")} ₸` : ""}`, clear: () => update({ min: 0, max: PRICE_LIMIT }) }] : []),
    ...(filters.nearby ? [{ key: "nearby", label: `В радиусе ${filters.radius} км`, clear: () => { update({ nearby: false, radius: 3, sort: filters.sort === "distance" ? "recommended" : filters.sort }); geolocation.clear(); } }] : []),
    ...(filters.now ? [{ key: "now", label: "Можно забрать сейчас", clear: () => update({ now: false }) }] : []),
    ...(filters.soon ? [{ key: "soon", label: "В течение 2 часов", clear: () => update({ soon: false }) }] : []),
    ...(filters.favorites ? [{ key: "favorites", label: "Избранное", clear: () => update({ favorites: false }) }] : []),
  ];
  const sorting = <SelectControl label="Сортировка" triggerLabel={`Сортировка: ${filters.sort === "distance" ? "Ближе ко мне" : sortOptions.find(option => option.value === filters.sort)?.label}`} value={filters.sort} onValueChange={sort => update({ sort })} options={geolocation.point && filters.nearby ? [...sortOptions, { value: "distance", label: "Ближе ко мне", description: "По расстоянию от вас" }] : sortOptions} icon={<ArrowDownUp size={18} />} />;


  return <>
    <main id="main" aria-busy={!locationRequired && (loading || refreshing)} className={`catalogue-page page-container${firstFavorite ? " catalogue-first-favorite" : ""}`}>
      <nav className="breadcrumbs" aria-label="Хлебные крошки"><Link href="/">Главная</Link><span aria-hidden="true">/</span><span aria-current="page">Предложения</span></nav>
      <div className="catalogue-heading"><div><h1>{filters.favorites ? "Ваше избранное" : "Вкусное в Астане"}</h1><p>{filters.favorites ? "Сохранённые блюда, к которым хочется вернуться." : "Любимые блюда по приятной цене. Выбирайте и забирайте сами."}</p></div><span className="catalogue-location"><MapPin size={18} aria-hidden="true" />Астана · самовывоз</span></div>
      {!firstFavorite && <>
      <OfferSearch offers={suggestions} query={filters.q} hasFilters={hasSearchFilters} onSearch={q => update({ q })} />
      <CatalogueCategories offers={offers} counts={data.categoryCounts} selected={filters.category} onSelect={category => update({ category })} />
      </>}
      <div className="catalogue-layout">
      {!firstFavorite && <CatalogueFilterPanel filters={filters} districts={data.districts} bounds={data.priceBounds ?? null} activeCount={chips.length} onChange={update} onReset={reset} nearby={{ ready: !!geolocation.point, pending: geolocation.pending, error: geolocation.error, locate: geolocation.locate, clear: geolocation.clear }} mobileSort={<div className="catalogue-sort">{sorting}</div>} />}
        <section className="catalogue-results" aria-labelledby="catalogue-results-title">
          {!firstFavorite && chips.length > 0 && <div className="active-filters" aria-label="Применённые фильтры"><AnimatePresence initial={false} mode="popLayout">{chips.map(chip => <FilterChip key={chip.key} label={chip.label} onRemove={chip.clear} />)}</AnimatePresence></div>}
          {firstFavorite ? <h2 id="catalogue-results-title" className="sr-only">Избранные предложения</h2> : <div className="catalogue-toolbar">
            <h2 id="catalogue-results-title" className="result-count" tabIndex={-1}><span role="status" aria-atomic="true">Найдено: {locationRequired || loading || error ? "…" : <AnimatedNumber value={data.totalElements} />}</span></h2>
            <div className="catalogue-sort desktop-catalogue-sort" data-active={filters.sort !== "recommended"}>{sorting}</div>
            <div className="view-switch" aria-label="Вид предложений"><Hint label="Показать карточки"><button aria-label="Список предложений" aria-pressed={filters.view === "list"} onClick={() => void setFilters({ view: "list" })}>{filters.view === "list" && <motion.span className="view-switch-indicator" layoutId="catalogue-view-indicator" transition={layoutTransition} />}<LayoutGrid size={19} /></button></Hint><Hint label="Карта пока недоступна"><button aria-label="Предложения на карте" aria-pressed={filters.view === "map"} onClick={() => void setFilters({ view: "map" })}>{filters.view === "map" && <motion.span className="view-switch-indicator" layoutId="catalogue-view-indicator" transition={layoutTransition} />}<Map size={19} /></button></Hint></div>
            <button className="mobile-view-toggle" aria-label={filters.view === "map" ? "Показать карточки" : "Показать карту"} onClick={() => void setFilters({ view: filters.view === "map" ? "list" : "map" })}>{filters.view === "map" ? <LayoutGrid size={19} aria-hidden="true" /> : <Map size={19} aria-hidden="true" />}</button>
          </div>}
          {!firstFavorite && <p className="demo-note catalogue-demo-note">Заведения, цены и остатки не проверены. Бронирование недоступно.</p>}
          {filters.favorites && <p className="favorites-note">Сохранено в браузере: {favorites.length}. {favorites.length > 100 && "Показаны результаты для первых 100 сохранённых записей. Остальные идентификаторы сохранены."}</p>}
          {locationRequired ? <div className="catalogue-empty" role="status"><h3>Найдём предложения рядом</h3><p>Разрешите геолокацию, чтобы рассчитать расстояния. Точное местоположение не сохраняется.</p><button className="button button-primary" disabled={geolocation.pending} onClick={() => geolocation.locate(() => update({ nearby: true }))}>{geolocation.pending ? "Определяем…" : "Определить местоположение"}</button></div> : loading ? <div className="catalogue-grid catalogue-skeleton" role="status" aria-label="Обновляем предложения" aria-busy="true">{Array.from({ length: 12 }, (_, index) => <OfferSkeleton key={index} />)}</div> : error ? <div role="alert"><p>Не удалось загрузить предложения. {error}</p><button className="button button-primary" onClick={retry}>Повторить</button></div> : <>
          {filters.nearby && (data.withoutCoordinates ?? 0) > 0 && <p className="nearby-coverage" role="status">Предложения без координат не показаны: {data.withoutCoordinates}.</p>}
          {results.length === 0 ? <div className={`catalogue-empty${filters.favorites && favorites.length ? " catalogue-empty-with-archive" : ""}`}>{filters.favorites && favorites.length === 0 ? <Image className="empty-favorites-art" src={favoritesArt} alt="" width={180} height={120} sizes="180px" /> : filters.favorites ? <Heart size={32} aria-hidden="true" /> : <SearchX size={32} aria-hidden="true" />}<h3>{empty.title}</h3><p>{empty.description}</p>{empty.action && (empty.action === "filters" || chips.length > 0) && <button className="button button-primary" onClick={empty.action === "filters" ? () => update({ q: "", category: "all", district: "", min: 0, max: PRICE_LIMIT, soon: false, now: false, nearby: false }) : reset}>{empty.action === "filters" ? "Сбросить фильтры избранного" : "Посмотреть все предложения"}</button>}</div> : filters.view === "map" ? <div className="catalogue-empty" role="status"><h3>Карта пока недоступна</h3><p>Отображение на карте пока не подключено. Расстояния доступны в каталоге при поиске рядом.</p><button className="button button-primary" onClick={() => void setFilters({ view: "list" })}>Показать список</button></div> :
            <div className="catalogue-grid"><AnimatePresence initial={false} mode="popLayout">{results.map(offer => <CatalogueCard key={offer.id} offer={offer} referenceNow={now} favorite={favorites.includes(offer.id)} onFavorite={() => toggleFavorite(offer.id)} href={hrefFor(offer)} />)}</AnimatePresence></div>}
          {filters.view === "list" && <CataloguePagination page={data.page} size={data.size} totalElements={data.totalElements} visible={results.length} onPage={changePage} />}
          </>}
          {filters.favorites && <FavoritesArchive favoriteIds={favorites} now={now} hrefFor={hrefFor} onRemove={toggleFavorite} />}
        </section>
      </div>
    </main>
  </>;
}
