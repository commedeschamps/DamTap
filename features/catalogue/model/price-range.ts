import { PRICE_LIMIT, type CatalogueFilters } from "./filters";

export type PriceDraft = { lower: string; upper: string };
export const priceDraft = (
  filters: Pick<CatalogueFilters, "min" | "max">,
): PriceDraft => ({
  lower: filters.min ? String(filters.min) : "",
  upper: filters.max === PRICE_LIMIT ? "" : String(filters.max),
});

export function readPriceDraft(draft: PriceDraft) {
  const min = draft.lower === "" ? 0 : Number(draft.lower);
  const max = draft.upper === "" ? PRICE_LIMIT : Number(draft.upper);
  const error = ![min, max].every(
    (value) => Number.isInteger(value) && value >= 0 && value <= PRICE_LIMIT,
  )
    ? "Укажите целую неотрицательную сумму в тенге."
    : min > max
      ? "Цена «От» не должна превышать цену «До»."
      : "";
  return { min, max, error };
}
/** Expand the scale only when needed; editing a value never contracts the track. */
export function priceScaleMaximum(draft: PriceDraft, previous: number) {
  const { min, max, error } = readPriceDraft(draft);
  return error
    ? previous
    : Math.max(previous, min, max === PRICE_LIMIT ? 0 : max);
}
