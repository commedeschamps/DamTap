import { offerImagePath } from "../model/images";
import generatedImages from "../model/generated-images.json";
import type { Offer, OfferCategory } from "../model/offer";
import { record } from "../../../shared/api/client";

const categories: readonly string[] = [
  "ready",
  "bakery",
  "fruits",
  "dairy",
  "meat",
  "groceries",
  "drinks",
];
function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim())
    throw new Error("Expected text");
  return value;
}

function validInteger(
  value: unknown,
  minimum = 0,
  maximum = 1_000_000,
): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function integer(value: unknown, minimum = 0, maximum = 1_000_000): number {
  if (!validInteger(value, minimum, maximum))
    throw new Error("Expected integer");
  return value;
}

function timestamp(value: unknown): string {
  const result = text(value);
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(
      result,
    ) ||
    !Number.isFinite(Date.parse(result))
  )
    throw new Error("Expected ISO timestamp");
  return result;
}

function category(value: unknown): OfferCategory {
  switch (value) {
    case "ready":
    case "bakery":
    case "fruits":
    case "dairy":
    case "meat":
    case "groceries":
    case "drinks":
      return value;
    default:
      throw new Error("Unknown category");
  }
}
/** Transport is validated as unknown before mapping; geographic distance is not user-relative. */
export type OfferDto = {
  id: string;
  title: string;
  venue: string;
  category: OfferCategory;
  district: string;
  address: string;
  image: string;
  distanceKm: number;
  price: number;
  oldPrice: number;
  dynamicPricing?: boolean;
  managed?: boolean;
  restaurantId?: string;
  pickupStartsAt: string;
  userDistanceKm?: number;
  endsAt: string;
  safeUntil?: string;
  pickupInstructions: string;
  quantityLeft: number;
  allergens: string[];
};

function readOfferDto(payload: unknown): OfferDto {
  if (!record(payload)) throw new Error("Expected offer");
  const image = text(payload.image);
  if (!offerImagePath(image)) throw new Error("Unsafe image");
  if (
    !Array.isArray(payload.allergens) ||
    !payload.allergens.every(
      (item: unknown): item is string => typeof item === "string",
    )
  )
    throw new Error("Invalid allergens");
  const price = integer(payload.price, 1),
    oldPrice = integer(payload.oldPrice, 1);
  const pickupStartsAt = timestamp(payload.pickupStartsAt),
    endsAt = timestamp(payload.endsAt);
  const safeUntil =
    payload.safeUntil == null ? undefined : timestamp(payload.safeUntil);
  if (oldPrice < price || Date.parse(pickupStartsAt) >= Date.parse(endsAt))
    throw new Error("Invalid price/window");
  if (safeUntil && Date.parse(safeUntil) < Date.parse(endsAt)) {
    throw new Error("Invalid safety deadline");
  }
  if (
    typeof payload.distanceKm !== "number" ||
    !Number.isFinite(payload.distanceKm) ||
    payload.distanceKm < 0 ||
    payload.distanceKm > 1000
  )
    throw new Error("Invalid stored distance");
  const userDistanceKm = payload.userDistanceKm;
  if (
    userDistanceKm != null &&
    (typeof userDistanceKm !== "number" ||
      !Number.isFinite(userDistanceKm) ||
      userDistanceKm < 0 ||
      userDistanceKm > 20020)
  )
    throw new Error("Invalid geographic distance");
  return {
    ...(payload.managed === true ? { managed: true } : {}),
    ...(typeof payload.restaurantId === "string" &&
    /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(payload.restaurantId)
      ? { restaurantId: payload.restaurantId }
      : {}),
    ...(payload.dynamicPricing === true ? { dynamicPricing: true } : {}),
    ...(safeUntil ? { safeUntil } : {}),
    ...(typeof userDistanceKm === "number" ? { userDistanceKm } : {}),
    id: text(payload.id),
    title: text(payload.title),
    venue: text(payload.venue),
    category: category(payload.category),
    district: text(payload.district),
    address: text(payload.address),
    image,
    distanceKm: payload.distanceKm,
    price,
    oldPrice,
    pickupStartsAt,
    endsAt,
    pickupInstructions: text(payload.pickupInstructions),
    quantityLeft: integer(payload.quantityLeft),
    allergens: [...payload.allergens],
  };
}

export function offerFromDto(dto: OfferDto): Offer {
  return {
    ...dto,
    allergens: [...dto.allergens],
    imageIsGenerated: generatedImages.includes(dto.image),
  };
}

export function readOffer(payload: unknown): Offer {
  return offerFromDto(readOfferDto(payload));
}

export type OfferPageData = {
  items: Offer[];
  page: number;
  size: number;
  totalElements: number;
  categoryCounts: Record<string, number>;
  districts: string[];
  priceBounds?: { min: number; max: number } | null;
  withoutCoordinates?: number;
};

export function readOfferPage(payload: unknown): OfferPageData {
  return decodePage(payload, false);
}

export function readHomePage(payload: unknown): OfferPageData {
  return decodePage(payload, true);
}

function decodePage(
  payload: unknown,
  skipInvalidPricesAndStock: boolean,
): OfferPageData {
  if (
    !record(payload) ||
    !Array.isArray(payload.items) ||
    !record(payload.categoryCounts)
  )
    throw new Error("Expected page");
  if (!Array.isArray(payload.districts)) throw new Error("Expected districts");
  const districts = payload.districts.map(text);
  const counts: Record<string, number> = {};
  if ("desserts" in payload.categoryCounts)
    counts.desserts = integer(
      payload.categoryCounts.desserts,
      0,
      Number.MAX_SAFE_INTEGER,
    );
  for (const key of ["all", ...categories])
    counts[key] = integer(
      payload.categoryCounts[key],
      0,
      Number.MAX_SAFE_INTEGER,
    );
  const page = integer(payload.page),
    size = integer(payload.size, 1),
    totalElements = integer(payload.totalElements, 0, Number.MAX_SAFE_INTEGER);
  if (
    size > 100 ||
    payload.items.length > size ||
    payload.items.length > totalElements
  )
    throw new Error("Invalid page bounds");
  let priceBounds: { min: number; max: number } | null = null;
  if (payload.priceBounds != null) {
    if (!record(payload.priceBounds)) throw new Error("Invalid price bounds");
    if (payload.priceBounds.min != null || payload.priceBounds.max != null) {
      const min = integer(payload.priceBounds.min, 1),
        max = integer(payload.priceBounds.max, min);
      priceBounds = { min, max };
    }
  }
  const withoutCoordinates =
    payload.withoutCoordinates == null
      ? 0
      : integer(payload.withoutCoordinates, 0, Number.MAX_SAFE_INTEGER);
  const items = skipInvalidPricesAndStock
    ? payload.items.filter(
        (item: unknown) =>
          !record(item) ||
          (validInteger(item.price, 1) &&
            validInteger(item.oldPrice, item.price) &&
            validInteger(item.quantityLeft)),
      )
    : payload.items;
  return {
    priceBounds,
    withoutCoordinates,
    items: items.map(readOffer),
    page,
    size,
    totalElements,
    categoryCounts: counts,
    districts,
  };
}
