export type OfferSubcategory = "desserts" | "soups" | "sushi" | "salads";
export type OfferCategory =
  | "ready"
  | "bakery"
  | "fruits"
  | "dairy"
  | "meat"
  | "groceries"
  | "drinks"
  | OfferSubcategory;

export type Offer = {
  id: string;
  title: string;
  venue: string;
  category: OfferCategory;
  subcategory?: OfferSubcategory;
  district: string;
  address: string;
  image: string;
  imageIsIllustration?: boolean;
  imageIsGenerated?: boolean;
  /** Legacy stored distance; never a verified distance from the visitor. */
  distanceKm: number;
  /** Computed by the server only for an explicit nearby request. */
  userDistanceKm?: number;
  /** Цена в тенге. */
  price: number;
  oldPrice: number;
  dynamicPricing?: boolean;
  /** Pickup and allergen information comes from the partner. */
  managed?: boolean;
  restaurantId?: string;
  /** Дата окончания предложения в формате ISO 8601. */
  endsAt: string;
  /** Срок безопасного употребления в формате ISO 8601, если указан заведением. */
  safeUntil?: string;
  /** Начало выдачи в формате ISO 8601; забрать нужно до endsAt. */
  pickupStartsAt: string;
  pickupInstructions: string;
  quantityLeft: number;
  allergens: string[];
};

export type OfferSort =
  | "recommended"
  | "price"
  | "ending"
  | "discount"
  | "distance";

export function sortOffers(offers: Offer[], sort: OfferSort): Offer[] {
  const sorted = [...offers];
  switch (sort) {
    case "distance":
      return sorted.sort(
        (a, b) =>
          (a.userDistanceKm ?? Infinity) - (b.userDistanceKm ?? Infinity),
      );
    case "price":
      return sorted.sort((a, b) => a.price - b.price);
    case "ending":
      return sorted.sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt));
    case "discount":
      return sorted.sort((a, b) => {
        // Compare price fractions exactly. API prices are integer KZT up to 1,000,000.
        const difference = a.price * b.oldPrice - b.price * a.oldPrice;
        return difference || Date.parse(a.endsAt) - Date.parse(b.endsAt);
      });
    default:
      return sorted;
  }
}

export type OfferAvailability = "available" | "expired" | "sold-out";
export type PickupWindow = Pick<Offer, "pickupStartsAt" | "endsAt">;
export function availability(
  offer: Pick<Offer, "endsAt" | "quantityLeft">,
  now: number,
): OfferAvailability {
  return Date.parse(offer.endsAt) <= now
    ? "expired"
    : offer.quantityLeft <= 0
      ? "sold-out"
      : "available";
}

export function featuredOffers(offers: Offer[], now: number): Offer[] {
  const eligible = offers.filter(
    (offer) =>
      availability(offer, now) === "available" &&
      Number.isFinite(Date.parse(offer.endsAt)) &&
      Number.isSafeInteger(offer.quantityLeft) &&
      Number.isSafeInteger(offer.price) &&
      Number.isSafeInteger(offer.oldPrice) &&
      offer.price > 0 &&
      offer.price < offer.oldPrice,
  );
  return sortOffers(eligible, "discount").slice(0, 5);
}
