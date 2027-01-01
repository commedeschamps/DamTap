import type { Offer } from "../features/offers/model/offer";

export function readFavoriteIds(raw: string): string[] {
  try {
    const saved: unknown = JSON.parse(raw);
    return Array.isArray(saved)
      ? [...new Set(saved.filter((id): id is string => typeof id === "string"))]
      : [];
  } catch {
    return [];
  }
}

/** Explicit membership makes an Undo safe after unrelated favorite changes. */
export function withFavoriteMembership(
  favorites: string[],
  id: string,
  selected: boolean,
): string[] {
  return selected
    ? [...new Set([...favorites, id])]
    : favorites.filter((item) => item !== id);
}

export function archivedFavorites(
  offers: Offer[],
  favorites: string[],
  now: number,
) {
  const byId = new Map(offers.map((offer) => [offer.id, offer]));
  return favorites.flatMap((id) => {
    const offer = byId.get(id) ?? null;
    return offer && Date.parse(offer.endsAt) > now && offer.quantityLeft > 0
      ? []
      : [{ id, offer }];
  });
}

/** Keep local IDs whose import has not been acknowledged. */
export async function importGuestFavorites(
  localIds: readonly string[],
  addToAccount: (ids: readonly string[]) => Promise<readonly string[]>,
) {
  const requested = [...new Set(localIds)];
  if (!requested.length) return [];
  const accepted = new Set(await addToAccount(requested));
  return requested.filter((id) => !accepted.has(id));
}
