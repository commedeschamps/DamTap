export type OfferSubcategory = "desserts" | "soups" | "sushi" | "salads";
export type OfferCategory = "ready" | "bakery" | "fruits" | "dairy" | "meat" | "groceries" | "drinks" | OfferSubcategory;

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
  /** Дата окончания предложения в формате ISO 8601. */
  endsAt: string;
  /** Начало выдачи в формате ISO 8601; забрать нужно до endsAt. */
  pickupStartsAt: string;
  pickupInstructions: string;
  quantityLeft: number;
  allergens: string[];
};

export type OfferSort = "recommended" | "price" | "ending" | "discount" | "distance";

export function sortOffers(offers: Offer[], sort: OfferSort): Offer[] {
  const sorted = [...offers];
  switch (sort) {
    case "distance": return sorted.sort((a, b) => (a.userDistanceKm ?? Infinity) - (b.userDistanceKm ?? Infinity));
    case "price": return sorted.sort((a, b) => a.price - b.price);
    case "ending": return sorted.sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt));
    case "discount": return sorted.sort((a, b) => (a.oldPrice > 0 ? a.price / a.oldPrice : 1) - (b.oldPrice > 0 ? b.price / b.oldPrice : 1));
    default: return sorted;
  }
}

export type OfferAvailability = "available" | "expired" | "sold-out";
export type PickupWindow = Pick<Offer, "pickupStartsAt" | "endsAt">;
export function availability(offer: Pick<Offer, "endsAt" | "quantityLeft">, now: number): OfferAvailability {
  return Date.parse(offer.endsAt) <= now ? "expired" : offer.quantityLeft <= 0 ? "sold-out" : "available";
}
