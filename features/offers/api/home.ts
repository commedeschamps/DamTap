import type { OfferPageData } from "./decoder";

// The API's discount sort uses stored prices before effective prices are applied.
// Read each page once in stable catalogue order, sharing it with the home grid.
export async function loadHomeCatalogue(
  fetchPage: (query: string) => Promise<OfferPageData>,
) {
  const query = (page: number) => `page=${page}&size=100`;
  const first = await fetchPage(query(0));
  const items = new Map(first.items.map((offer) => [offer.id, offer]));
  for (let page = 1; page * first.size < first.totalElements; page++) {
    const next = await fetchPage(query(page));
    for (const offer of next.items) items.set(offer.id, offer);
    if ((page + 1) * next.size >= next.totalElements) break;
  }
  return { ...first, items: [...items.values()], initialNow: Date.now() };
}
