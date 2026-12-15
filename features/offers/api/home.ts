import type { OfferPageData } from "./decoder";

// Spring selects the grid first and appends globally ranked deals not already
// present. Counts cover the whole catalogue, so totalElements is not a cursor.
export async function loadHomeCatalogue(
  fetchPage: (query: string) => Promise<OfferPageData>,
) {
  const selection = await fetchPage("view=home");
  return { ...selection, initialNow: Date.now() };
}
