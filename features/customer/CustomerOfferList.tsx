"use client";

import OfferCard from "@/components/OfferCard";
import useFavorites from "@/features/favorites/useFavorites";
import type { Offer } from "@/features/offers/model/offer";

export default function CustomerOfferList({
  offers,
  now,
  pickupInstructions = false,
}: {
  offers: Offer[];
  now: number;
  pickupInstructions?: boolean;
}) {
  const [favoriteIds, toggle] = useFavorites(offers);
  return (
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {offers.map((offer) => (
        <li
          key={offer.id}
          className="min-w-0"
        >
          <OfferCard
            offer={offer}
            referenceNow={now}
            favorite={favoriteIds.includes(offer.id)}
            onFavorite={() => toggle(offer.id)}
          />
          {pickupInstructions && offer.pickupInstructions && (
            <details className="mt-1 border-b border-border px-2 text-label">
              <summary className="min-h-control cursor-pointer py-3 font-bold text-primary-dark">
                Как забрать
              </summary>
              <p className="pb-3 wrap-anywhere whitespace-pre-line text-muted-readable">
                {offer.pickupInstructions}
              </p>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
