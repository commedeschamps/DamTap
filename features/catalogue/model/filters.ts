import type { OfferSort } from "../../offers/model/offer";

export const PRICE_LIMIT = 3000;
export type CatalogueFilters = {
  q: string; category: string; district: string; max: number;
  sort: OfferSort; favorites: boolean; soon: boolean;
};

export type CatalogueState = CatalogueFilters & { page: number; view: "list" | "map" };
