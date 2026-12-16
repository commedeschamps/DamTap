import type { Offer } from "../features/offers/model/offer";
import { nextAstanaMidnight } from "./pickup-time";

/** Wake only when a visible label or availability can change. */
export function nextOfferChange(
  offers: (Pick<Offer, "endsAt" | "quantityLeft"> &
    Partial<Pick<Offer, "pickupStartsAt">>)[],
  now: number,
  countdown = false,
) {
  let next = Infinity;
  for (const offer of offers) {
    if (offer.quantityLeft <= 0) continue;
    const end = Date.parse(offer.endsAt);
    // Relative pickup labels must also change when the calendar day changes.
    if (end > now) next = Math.min(next, nextAstanaMidnight(now));
    if (offer.pickupStartsAt && end > now) {
      const minutes = Math.ceil((end - now) / 60_000);
      next = Math.min(
        next,
        end - (countdown ? minutes - 1 : Math.min(minutes - 1, 60)) * 60_000,
      );
    }
    const start = Date.parse(offer.pickupStartsAt ?? "");
    if (start > now && end > now) {
      const remainingMinutes = Math.ceil((start - now) / 60_000);
      next = Math.min(
        next,
        start - Math.min(remainingMinutes - 1, 60) * 60_000,
      );
    }
    for (const boundary of [end - 2 * 3_600_000, end]) {
      if (boundary > now && boundary < next) next = boundary;
    }
  }
  return Number.isFinite(next) ? next : null;
}
