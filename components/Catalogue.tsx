"use client";

import Link from "next/link";
import Image from "next/image";
import favoritesArt from "@/public/images/mascot-favorites.webp";
import { Drawer } from "vaul";
import { useQueryStates } from "nuqs";
import { AnimatePresence, motion } from "motion/react";
import { layoutTransition } from "@/lib/motion";
import { useState } from "react";
import { ArrowDownUp, Heart, LayoutGrid, Map, MapPin, SearchX, SlidersHorizontal, X } from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import { catalogueParsers } from "@/lib/search-params";
import { catalogueCategories, catalogueEmptyState, PRICE_LIMIT, sortOptions, type CatalogueFilters } from "@/lib/catalogue";
import FilterPanel from "./FilterPanel";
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
import type { OfferPageData } from "@/features/offers/api/decoder";

export default function Catalogue({ initialPage, initialQuery, initialNow }: { initialPage: OfferPageData; initialQuery: string; initialNow: number }) {
  const [filters, setFilters] = useQueryStates(catalogueParsers, { history: "push", shallow: true });
  const [favorites, toggleFavorite] = useFavorites(initialPage.items);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const firstFavorite = filters.favorites && favorites.length === 0;
  const query = catalogueQuery(filters, favorites.slice(0, 100));
  const { data, loading, refreshing, error, retry } = useCatalogue(query, initialQuery, initialPage);
  const offers = data.items;
  const now = useOfferClock(initialNow, offers);
  const available = offers.filter(offer => Date.parse(offer.endsAt) > now && offer.quantityLeft > 0);
  const results = available;
  const suggestions: Offer[] = []; // No suggestions from a partial page; server search is authoritative.
  const empty = catalogueEmptyState(offers, filters, favorites, now);
  const hasSearchFilters = filters.category !== "all" || !!filters.district || filters.max !== PRICE_LIMIT || filters.favorites || filters.soon;
  const update = (value: Partial<CatalogueFilters>) => {
    const { category, ...rest } = value;
    if (category === undefined) { void setFilters({ ...rest, page: 0 }); return; }
    const parsedCategory = catalogueParsers.category.parse(category);
    if (parsedCategory !== null) void setFilters({ ...rest, category: parsedCategory, page: 0 });
  };
  const reset = () => { void setFilters({ page: null, q: null, category: null, district: null, max: null, sort: null, favorites: null, soon: null }); };
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category !== "all") params.set("category", filters.category);
  if (filters.district) params.set("district", filters.district);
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
    ...(filters.max !== PRICE_LIMIT ? [{ key: "max", label: `До ${Math.max(0, Math.min(PRICE_LIMIT, filters.max)).toLocaleString("ru-RU")} ₸`, clear: () => update({ max: PRICE_LIMIT }) }] : []),
    ...(filters.soon ? [{ key: "soon", label: "В течение 2 часов", clear: () => update({ soon: false }) }] : []),
    ...(filters.favorites ? [{ key: "favorites", label: "Избранное", clear: () => update({ favorites: false }) }] : []),
  ];
  const panel = <FilterPanel filters={filters} districts={data.districts} onChange={update} onReset={reset} />;

  return <>
    <main id="main" aria-busy={loading || refreshing} className={`catalogue-page page-container${firstFavorite ? " catalogue-first-favorite" : ""}`}>
      <nav className="breadcrumbs" aria-label="Хлебные крошки"><Link href="/">Главная</Link><span aria-hidden="true">/</span><span aria-current="page">Предложения</span></nav>
      <div className="catalogue-heading"><div><h1>{filters.favorites ? "Ваше избранное" : "Вкусное в Астане"}</h1><p>{filters.favorites ? "Сохранённые блюда, к которым хочется вернуться." : "Любимые блюда по приятной цене. Выбирайте и забирайте сами."}</p></div><span className="catalogue-location"><MapPin size={18} aria-hidden="true" />Астана · самовывоз</span></div>
      {!firstFavorite && <>
      <OfferSearch offers={suggestions} query={filters.q} hasFilters={hasSearchFilters} onSearch={q => update({ q })} />
      <CatalogueCategories offers={offers} counts={data.categoryCounts} selected={filters.category} onSelect={category => update({ category })} />
      <div className="quick-filters" aria-label="Быстрые фильтры">
        <button aria-pressed={filters.max === 1500} onClick={() => update({ max: filters.max === 1500 ? PRICE_LIMIT : 1500 })}>До 1 500 ₸</button>
        <button aria-pressed={filters.soon} onClick={() => update({ soon: !filters.soon })}>Закончатся за 2 часа</button>
        <button className="quick-favorites" aria-pressed={filters.favorites} onClick={() => update({ favorites: !filters.favorites })}><Heart size={16} aria-hidden="true" />Избранное</button>
      </div>
      </>}
      <div className="catalogue-layout">
        {!firstFavorite && <aside className="catalogue-sidebar" aria-label="Фильтры предложений"><h2><SlidersHorizontal size={18} aria-hidden="true" />Фильтры</h2>{panel}</aside>}
        <section className="catalogue-results" aria-labelledby="catalogue-results-title">
          {firstFavorite ? <h2 id="catalogue-results-title" className="sr-only">Избранные предложения</h2> : <div className="catalogue-toolbar">
            <h2 id="catalogue-results-title" className="result-count" tabIndex={-1}><span role="status" aria-atomic="true">Найдено: <AnimatedNumber value={data.totalElements} /></span></h2>
            <Drawer.Root open={drawerOpen} onOpenChange={setDrawerOpen} handleOnly shouldScaleBackground={false}>
              <Drawer.Trigger className="button button-outline mobile-filter-trigger"><SlidersHorizontal size={18} />Фильтры{chips.length > 0 ? ` · ${chips.length}` : ""}</Drawer.Trigger>
              <Drawer.Portal><Drawer.Overlay className="filter-overlay vaul-filter-overlay" /><Drawer.Content className="filter-drawer vaul-filter-drawer">
                <div className="drawer-handle-area"><Drawer.Handle className="drawer-handle" aria-label="Потяните вниз, чтобы закрыть фильтры" /></div>
                <div className="drawer-heading"><Drawer.Title>Фильтры</Drawer.Title><Drawer.Close className="icon-button" aria-label="Закрыть фильтры"><X size={20} /></Drawer.Close></div>
                <Drawer.Description className="drawer-description">Выберите бюджет, район и время. Результаты обновляются сразу.</Drawer.Description>
                <div className="drawer-body">{panel}</div>
                <div className="drawer-footer"><Drawer.Close className="button button-primary">Показать предложения · {data.totalElements}</Drawer.Close></div>
              </Drawer.Content></Drawer.Portal>
            </Drawer.Root>
            <div className="catalogue-sort" data-active={filters.sort !== "recommended"}><SelectControl label="Сортировка" triggerLabel={`Сортировка: ${sortOptions.find(option => option.value === filters.sort)?.label}`} value={filters.sort} onValueChange={sort => update({ sort })} options={sortOptions} icon={<ArrowDownUp size={18} />} /></div>
            <div className="view-switch" aria-label="Вид предложений"><Hint label="Показать карточки"><button aria-label="Список предложений" aria-pressed={filters.view === "list"} onClick={() => void setFilters({ view: "list" })}>{filters.view === "list" && <motion.span className="view-switch-indicator" layoutId="catalogue-view-indicator" transition={layoutTransition} />}<LayoutGrid size={19} /></button></Hint><Hint label="Посмотреть на карте"><button aria-label="Предложения на карте" aria-pressed={filters.view === "map"} onClick={() => void setFilters({ view: "map" })}>{filters.view === "map" && <motion.span className="view-switch-indicator" layoutId="catalogue-view-indicator" transition={layoutTransition} />}<Map size={19} /></button></Hint></div>
            <button className="mobile-view-toggle" aria-label={filters.view === "map" ? "Показать карточки" : "Показать карту"} onClick={() => void setFilters({ view: filters.view === "map" ? "list" : "map" })}>{filters.view === "map" ? <LayoutGrid size={19} aria-hidden="true" /> : <Map size={19} aria-hidden="true" />}</button>
          </div>}
          {!firstFavorite && chips.length > 0 && <div className="active-filters" aria-label="Применённые фильтры"><AnimatePresence initial={false} mode="popLayout">{chips.map(chip => <FilterChip key={chip.key} label={chip.label} onRemove={chip.clear} />)}</AnimatePresence><button className="text-link clear-filters" onClick={reset}>Сбросить все</button></div>}
          {!firstFavorite && <p className="demo-note catalogue-demo-note"><span>Данные сервера.</span> Заведения и исходный набор данных не проверены. Бронирование недоступно.</p>}
          {filters.favorites && <p className="favorites-note">Сохранено в браузере: {favorites.length}. {favorites.length > 100 && "Показаны результаты для первых 100 сохранённых записей. Остальные идентификаторы сохранены."}</p>}
          {loading ? <p role="status" aria-busy="true">Обновляем предложения…</p> : error ? <div role="alert"><p>Не удалось загрузить предложения. {error}</p><button className="button button-primary" onClick={retry}>Повторить</button></div> : <>
          {results.length === 0 ? <div className={`catalogue-empty${filters.favorites && favorites.length ? " catalogue-empty-with-archive" : ""}`}>{filters.favorites && favorites.length === 0 ? <Image className="empty-favorites-art" src={favoritesArt} alt="" width={180} height={120} sizes="180px" /> : filters.favorites ? <Heart size={32} aria-hidden="true" /> : <SearchX size={32} aria-hidden="true" />}<h3>{empty.title}</h3><p>{empty.description}</p>{empty.action && (empty.action === "filters" || available.length > 0) && <button className="button button-primary" onClick={empty.action === "filters" ? () => update({ q: "", category: "all", district: "", max: PRICE_LIMIT, soon: false }) : reset}>{empty.action === "filters" ? "Сбросить фильтры избранного" : "Посмотреть все предложения"}</button>}</div> : filters.view === "map" ? <div className="catalogue-empty" role="status"><h3>Карта пока недоступна</h3><p>У заведений нет подтверждённых координат. Выберите список предложений.</p><button className="button button-primary" onClick={() => void setFilters({ view: "list" })}>Показать список</button></div> :
            <div className="catalogue-grid"><AnimatePresence initial={false} mode="popLayout">{results.map(offer => <CatalogueCard key={offer.id} offer={offer} referenceNow={now} favorite={favorites.includes(offer.id)} onFavorite={() => toggleFavorite(offer.id)} href={hrefFor(offer)} />)}</AnimatePresence></div>}
          <nav className="quick-filters" aria-label="Страницы каталога"><button disabled={filters.page <= 0} onClick={() => void setFilters({ page: filters.page - 1 })}>Назад</button><span>Страница {filters.page + 1} · Всего {data.totalElements}</span><button disabled={(filters.page + 1) * data.size >= data.totalElements} onClick={() => void setFilters({ page: filters.page + 1 })}>Далее</button></nav>
          </>}
          {filters.favorites && <FavoritesArchive favoriteIds={favorites} now={now} hrefFor={hrefFor} onRemove={toggleFavorite} />}
        </section>
      </div>
    </main>
  </>;
}
