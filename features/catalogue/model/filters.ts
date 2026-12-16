import type { OfferSort } from "../../offers/model/offer";

export const PRICE_LIMIT = 1_000_000;
export type CatalogueFilters = {
  q: string;
  category: string;
  district: string;
  min: number;
  max: number;
  sort: OfferSort;
  favorites: boolean;
  soon: boolean;
  now: boolean;
  nearby: boolean;
  radius: number;
};

export type CatalogueState = CatalogueFilters & {
  page: number;
  view: "list" | "map";
};

/** Integer KZT bounds shared by URL parsing, UI and API serialization. */
export function normalizePriceRange(min: number, max: number) {
  const upper = Number.isFinite(max)
    ? Math.max(0, Math.min(PRICE_LIMIT, Math.trunc(max)))
    : PRICE_LIMIT;
  const lower = Number.isFinite(min)
    ? Math.max(0, Math.min(upper, Math.trunc(min)))
    : 0;
  return { min: lower, max: upper };
}

export type Coordinates = { latitude: number; longitude: number };
