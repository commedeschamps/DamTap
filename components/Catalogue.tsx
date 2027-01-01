"use client";

import styles from "./Catalogue.module.css";
import { emptyState } from "@/components/ui/Status";
import { buttonClass, textLink } from "@/components/ui/actions";
import { OfferSkeleton } from "./OffersLoading";
import { useEffect } from "react";
import CataloguePagination from "./CataloguePagination";
import { boundedPage } from "@/features/catalogue/model/pagination";
import CatalogueHero from "./CatalogueHero";
import SmartCollections from "./SmartCollections";
import Image from "next/image";
import favoritesArt from "@/public/images/mascot-favorites.webp";
import { useQueryStates } from "nuqs";
import { Heart, LayoutGrid, Map, SearchX } from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import { catalogueParsers } from "@/lib/search-params";
import {
  catalogueCategories,
  catalogueEmptyState,
  PRICE_LIMIT,
  sortOptions,
  type CatalogueFilters,
} from "@/lib/catalogue";
import CatalogueFilterPanel from "./CatalogueFilters";
import useGeolocation from "@/features/catalogue/api/useGeolocation";
import CatalogueCategories from "./CatalogueCategories";
import OfferSearch from "./OfferSearch";
import SelectControl from "./ui/Select";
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
import { useSession } from "@/features/auth/Session";

const grid =
  "catalogue-grid relative grid grid-cols-3 gap-x-4 laptop:grid-cols-2 single-column:grid-cols-1";

export default function Catalogue({
  initialPage,
  initialQuery,
  initialNow,
}: {
  initialPage: OfferPageData;
  initialQuery: string;
  initialNow: number;
}) {
  const { enabled: authEnabled } = useSession();
  const [urlFilters, setFilters] = useQueryStates(catalogueParsers, {
    history: "push",
    shallow: true,
  });
  const filters = {
    ...urlFilters,
    radius: [1, 3, 5].includes(urlFilters.radius) ? urlFilters.radius : 3,
    sort:
      !urlFilters.nearby && urlFilters.sort === "distance"
        ? ("recommended" as const)
        : urlFilters.sort,
    ...normalizePriceRange(urlFilters.min, urlFilters.max),
  };
  const [favorites, toggleFavorite] = useFavorites(initialPage.items);
  const geolocation = useGeolocation(filters.nearby);
  const locationRequired = filters.nearby && !geolocation.point;
  const firstFavorite = filters.favorites && favorites.length === 0;
  const query = catalogueQuery(filters, favorites.slice(0, 100));
  const { data, loading, refreshing, refreshError, error, retry } =
    useCatalogue(
      query,
      initialQuery,
      initialPage,
      filters.nearby ? geolocation.point : null,
      !locationRequired,
    );
  const safePage = boundedPage(filters.page, data.totalElements, data.size);
  useEffect(() => {
    if (!locationRequired && !loading && !error && filters.page !== safePage) {
      void setFilters({ page: safePage }, { history: "replace" });
    }
  }, [locationRequired, loading, error, filters.page, safePage, setFilters]);

  const offers = data.items;
  const now = useOfferClock(initialNow, offers);
  const results = offers.filter(
    (offer) => Date.parse(offer.endsAt) > now && offer.quantityLeft > 0,
  );
  const nearby = { ...geolocation, ready: !!geolocation.point };
  const empty = catalogueEmptyState(offers, filters, favorites, now);
  const hasSearchFilters =
    filters.category !== "all" ||
    !!filters.district ||
    filters.min > 0 ||
    filters.max !== PRICE_LIMIT ||
    filters.favorites ||
    filters.soon ||
    filters.now ||
    filters.nearby;

  const changePage = (page: number) => {
    void setFilters({ page });
    const heading = document.getElementById("catalogue-results-title");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start", behavior: "instant" });
  };

  const update = (value: Partial<CatalogueFilters>) => {
    const { category, ...rest } = value;
    if (category === undefined) {
      void setFilters({ ...rest, page: 0 });
      return;
    }
    const parsedCategory = catalogueParsers.category.parse(category);
    if (parsedCategory !== null)
      void setFilters({ ...rest, category: parsedCategory, page: 0 });
  };

  const reset = () => {
    geolocation.clear();
    void setFilters({
      page: null,
      q: null,
      category: null,
      district: null,
      min: null,
      max: null,
      now: null,
      sort: null,
      nearby: null,
      radius: null,
      favorites: null,
      soon: null,
    });
  };

  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category !== "all") params.set("category", filters.category);
  if (filters.district) params.set("district", filters.district);
  if (filters.nearby) {
    params.set("nearby", "true");
    if (filters.radius !== 3) params.set("radius", String(filters.radius));
  }
  if (filters.min > 0) params.set("min", String(filters.min));
  if (filters.now) params.set("now", "true");
  if (filters.max !== PRICE_LIMIT) params.set("max", String(filters.max));
  if (filters.sort !== "recommended") params.set("sort", filters.sort);
  if (filters.favorites) params.set("favorites", "true");
  if (filters.soon) params.set("soon", "true");
  if (filters.view !== "list") params.set("view", filters.view);
  if (filters.page > 0) params.set("page", String(filters.page));

  const returnTo = `/offers${params.size ? `?${params}` : ""}`;
  const hrefFor = (offer: Offer) =>
    `/offers/${offer.id}?returnTo=${encodeURIComponent(returnTo)}`;

  const chips: { key: string; label: string; clear: () => void }[] = [];

  if (filters.sort === "discount") {
    chips.push({
      key: "discount",
      label: "Самые выгодные",
      clear: () => update({ sort: "recommended" }),
    });
  }

  if (filters.q) {
    chips.push({
      key: "q",
      label: `Поиск: ${filters.q}`,
      clear: () => update({ q: "" }),
    });
  }

  if (filters.category !== "all") {
    chips.push({
      key: "category",
      label:
        catalogueCategories.find((item) => item.id === filters.category)
          ?.label ?? filters.category,
      clear: () => update({ category: "all" }),
    });
  }

  if (filters.district) {
    chips.push({
      key: "district",
      label: filters.district,
      clear: () => update({ district: "" }),
    });
  }

  if (filters.min > 0 || filters.max !== PRICE_LIMIT) {
    chips.push({
      key: "price",
      label: [
        filters.min > 0 ? `От ${filters.min.toLocaleString("ru-RU")} ₸` : "",
        filters.max !== PRICE_LIMIT
          ? `До ${filters.max.toLocaleString("ru-RU")} ₸`
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
      clear: () => update({ min: 0, max: PRICE_LIMIT }),
    });
  }

  if (filters.nearby) {
    chips.push({
      key: "nearby",
      label: `В радиусе ${filters.radius} км`,
      clear: () => {
        update({
          nearby: false,
          radius: 3,
          sort: filters.sort === "distance" ? "recommended" : filters.sort,
        });
        geolocation.clear();
      },
    });
  }

  if (filters.now) {
    chips.push({
      key: "now",
      label: "Можно забрать сейчас",
      clear: () => update({ now: false }),
    });
  }

  if (filters.soon) {
    chips.push({
      key: "soon",
      label: "В течение 2 часов",
      clear: () => update({ soon: false }),
    });
  }

  if (filters.favorites) {
    chips.push({
      key: "favorites",
      label: "Избранное",
      clear: () => update({ favorites: false }),
    });
  }

  const sortLabel =
    filters.sort === "distance"
      ? "Ближе ко мне"
      : sortOptions.find((option) => option.value === filters.sort)?.label;
  const sorting = (
    <SelectControl
      label="Сортировка"
      triggerLabel={`Сортировка: ${sortLabel}`}
      value={filters.sort}
      onValueChange={(sort) => update({ sort })}
      options={
        geolocation.point && filters.nearby
          ? [
              ...sortOptions,
              {
                value: "distance",
                label: "Ближе ко мне",
                description: "По расстоянию от вас",
              },
            ]
          : sortOptions
      }
      className="shadow-search"
    />
  );

  return (
    <main
      id="main"
      aria-busy={!locationRequired && (loading || refreshing)}
      className={`catalogue-page page-container ${styles.decor} pt-4 pb-10 phone:pt-3 ${firstFavorite ? "catalogue-first-favorite" : ""}`}
    >
      <CatalogueHero favorites={filters.favorites}>
        {!firstFavorite && (
          <OfferSearch
            query={filters.q}
            params={query}
            origin={filters.nearby ? geolocation.point : null}
            hasFilters={hasSearchFilters}
            onSearch={(q) => update({ q })}
          />
        )}
      </CatalogueHero>
      {!firstFavorite && (
        <>
          <SmartCollections
            filters={filters}
            nearby={nearby}
            onChange={update}
          />
          {nearby.error && (
            <p
              className="mt-2 text-label text-error"
              role="alert"
            >
              {nearby.error}
            </p>
          )}
          <CatalogueCategories
            counts={data.categoryCounts}
            selected={filters.category}
            onSelect={(category) => update({ category })}
          />
        </>
      )}
      <div
        className={[
          "catalogue-layout mt-2 grid",
          "grid-cols-[var(--filter-sidebar-width)_minmax(0,1fr)] items-start",
          "gap-(--catalogue-gap) compact:mt-1 compact:grid-cols-1",
          "compact:gap-2",
          styles.catalogueLayout,
        ].join(" ")}
      >
        {!firstFavorite && (
          <CatalogueFilterPanel
            filters={filters}
            districts={data.districts}
            bounds={data.priceBounds ?? null}
            activeCount={chips.length}
            onChange={update}
            onReset={reset}
            nearby={nearby}
            mobileSort={
              <>
                <div
                  data-active={filters.sort !== "recommended"}
                  className={`catalogue-sort ${styles.catalogueSort}`}
                >
                  {sorting}
                </div>
                <button
                  className={[
                    "mobile-view-toggle hidden size-control shrink-0 place-items-center",
                    "rounded-button bg-surface",
                    "text-primary-dark shadow-search",
                    "phone:grid",
                  ].join(" ")}
                  aria-label={
                    filters.view === "map"
                      ? "Показать карточки"
                      : "Показать карту"
                  }
                  onClick={() =>
                    void setFilters({
                      view: filters.view === "map" ? "list" : "map",
                    })
                  }
                >
                  {filters.view === "map" ? (
                    <LayoutGrid
                      size={19}
                      aria-hidden="true"
                    />
                  ) : (
                    <Map
                      size={19}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </>
            }
          />
        )}
        <section
          className={`catalogue-results min-w-0 ${styles.catalogueResults}`}
          aria-labelledby="catalogue-results-title"
        >
          {firstFavorite ? (
            <h2
              id="catalogue-results-title"
              className="sr-only"
            >
              Избранные предложения
            </h2>
          ) : (
            <div className="catalogue-toolbar mb-1 flex min-h-control flex-wrap items-center gap-3 pt-1 compact:pt-0 phone:min-h-6 phone:gap-1">
              <h2
                id="catalogue-results-title"
                className={[
                  "result-count mr-auto inline-flex items-baseline gap-2",
                  "text-value font-extrabold tracking-normal",
                  "phone:mr-0 phone:min-w-0 phone:flex-1 phone:text-label",
                  "phone:whitespace-nowrap",
                  "[&_.animated-number]:text-primary-dark",
                ].join(" ")}
                tabIndex={-1}
              >
                <span
                  role="status"
                  aria-atomic="true"
                >
                  Найдено:{" "}
                  {locationRequired || loading || error ? (
                    "…"
                  ) : (
                    <AnimatedNumber value={data.totalElements} />
                  )}
                </span>
              </h2>
              <div
                className={`catalogue-sort desktop-catalogue-sort compact:hidden ${styles.catalogueSort}`}
                data-active={filters.sort !== "recommended"}
              >
                {sorting}
              </div>
              <div
                className={`view-switch flex gap-1 rounded-button phone:hidden ${styles.viewSwitch}`}
                role="group"
                aria-label="Вид предложений"
              >
                <Hint label="Показать карточки">
                  <button
                    aria-label="Список предложений"
                    aria-pressed={filters.view === "list"}
                    onClick={() => void setFilters({ view: "list" })}
                  >
                    <LayoutGrid size={19} />
                  </button>
                </Hint>
                <Hint label="Карта пока недоступна">
                  <button
                    aria-label="Предложения на карте"
                    aria-pressed={filters.view === "map"}
                    onClick={() => void setFilters({ view: "map" })}
                  >
                    <Map size={19} />
                  </button>
                </Hint>
              </div>
            </div>
          )}
          {!firstFavorite && chips.length > 0 && (
            <div
              className="active-filters relative mb-2 flex flex-wrap gap-2"
              role="group"
              aria-label="Применённые фильтры"
            >
              {chips.map((chip) => (
                <FilterChip
                  key={chip.key}
                  label={chip.label}
                  onRemove={chip.clear}
                />
              ))}
              {chips.length > 1 && (
                <button
                  className="min-h-control px-2 text-meta font-semibold text-primary-dark hover:underline"
                  onClick={reset}
                >
                  Сбросить всё
                </button>
              )}
            </div>
          )}
          {!firstFavorite && (
            <p className="demo-note catalogue-demo-note text-caption leading-(--leading-meta) text-muted-readable">
              {authEnabled
                ? "Демонстрационный каталог Астаны. Бронирование доступно после входа."
                : "Заведения, цены и остатки не проверены. Бронирование недоступно."}
            </p>
          )}
          {filters.favorites && (
            <p className="favorites-note mb-4 max-w-[60ch] text-label text-muted-readable">
              Сохранено: {favorites.length}.{" "}
              {favorites.length > 100 &&
                "Показаны результаты для первых 100 сохранённых записей. Остальные идентификаторы сохранены."}
            </p>
          )}
          {locationRequired ? (
            <div
              className={emptyState()}
              role="status"
            >
              <h3>Найдём предложения рядом</h3>
              <p>
                Разрешите геолокацию, чтобы рассчитать расстояния. Точное
                местоположение не сохраняется.
              </p>
              <button
                className={buttonClass()}
                disabled={geolocation.pending}
                onClick={() =>
                  geolocation.locate(() => update({ nearby: true }))
                }
              >
                {geolocation.pending
                  ? "Определяем…"
                  : "Определить местоположение"}
              </button>
            </div>
          ) : loading ? (
            <div
              className={`${grid} catalogue-skeleton min-h-[65dvh] gap-y-4`}
              role="status"
              aria-label="Обновляем предложения"
              aria-busy="true"
            >
              {Array.from({ length: 12 }, (_, index) => (
                <OfferSkeleton key={index} />
              ))}
            </div>
          ) : error ? (
            <div
              className={emptyState()}
              role="alert"
            >
              <h3>Не удалось загрузить предложения</h3>
              <p>{error}</p>
              <button
                className={buttonClass()}
                onClick={retry}
              >
                Повторить
              </button>
            </div>
          ) : (
            <>
              {refreshError && (
                <div
                  className={[
                    "catalogue-refresh-error mb-3 flex flex-wrap items-center",
                    "justify-between gap-x-3 rounded-button bg-surface px-3",
                    "text-meta text-warning",
                  ].join(" ")}
                  role="status"
                >
                  <p>
                    Не удалось обновить цены и остатки. Данные могли измениться.
                  </p>
                  <button
                    className={textLink}
                    disabled={refreshing}
                    onClick={retry}
                  >
                    Повторить
                  </button>
                </div>
              )}
              {filters.nearby && (data.withoutCoordinates ?? 0) > 0 && (
                <p
                  className="nearby-coverage mb-4 max-w-[65ch] text-meta text-muted-readable"
                  role="status"
                >
                  {"Предложения без координат не показаны: "}
                  {data.withoutCoordinates}.
                </p>
              )}
              {results.length === 0 ? (
                <div
                  className={emptyState(
                    filters.favorites && favorites.length > 0,
                  )}
                >
                  {filters.favorites && favorites.length === 0 ? (
                    <Image
                      className="empty-favorites-art rounded-card object-contain"
                      src={favoritesArt}
                      alt=""
                      width={180}
                      height={120}
                      sizes="180px"
                    />
                  ) : filters.favorites ? (
                    <Heart
                      size={32}
                      aria-hidden="true"
                    />
                  ) : (
                    <SearchX
                      size={32}
                      aria-hidden="true"
                    />
                  )}
                  <h3 className="wrap-anywhere">{empty.title}</h3>
                  <p className="min-w-0 wrap-anywhere">{empty.description}</p>
                  {!empty.action && !refreshError && (
                    <button
                      className={buttonClass("outline")}
                      disabled={refreshing}
                      onClick={retry}
                    >
                      Обновить предложения
                    </button>
                  )}
                  {empty.action &&
                    (empty.action === "filters" || chips.length > 0) && (
                      <button
                        className={buttonClass()}
                        onClick={
                          empty.action === "filters"
                            ? () => {
                                geolocation.clear();
                                update({
                                  q: "",
                                  category: "all",
                                  district: "",
                                  min: 0,
                                  max: PRICE_LIMIT,
                                  soon: false,
                                  now: false,
                                  nearby: false,
                                  radius: 3,
                                  sort: "recommended",
                                });
                              }
                            : reset
                        }
                      >
                        {empty.action === "filters"
                          ? "Сбросить фильтры избранного"
                          : "Посмотреть все предложения"}
                      </button>
                    )}
                </div>
              ) : filters.view === "map" ? (
                <div
                  className={emptyState()}
                  role="status"
                >
                  <h3>Карта пока недоступна</h3>
                  <p>
                    Отображение на карте пока не подключено. Расстояния доступны
                    в каталоге при поиске рядом.
                  </p>
                  <button
                    className={buttonClass()}
                    onClick={() => void setFilters({ view: "list" })}
                  >
                    Показать список
                  </button>
                </div>
              ) : (
                <div className={grid}>
                  {results.map((offer) => (
                    <CatalogueCard
                      key={offer.id}
                      offer={offer}
                      referenceNow={now}
                      favorite={favorites.includes(offer.id)}
                      onFavorite={() => toggleFavorite(offer.id)}
                      href={hrefFor(offer)}
                    />
                  ))}
                </div>
              )}
              {filters.view === "list" && (
                <CataloguePagination
                  page={data.page}
                  size={data.size}
                  totalElements={data.totalElements}
                  visible={results.length}
                  onPage={changePage}
                />
              )}
            </>
          )}
          {filters.favorites && (
            <FavoritesArchive
              favoriteIds={favorites}
              now={now}
              hrefFor={hrefFor}
              onRemove={toggleFavorite}
            />
          )}
        </section>
      </div>
    </main>
  );
}
