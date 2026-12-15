import {
  sortOffers,
  type Offer,
  type OfferCategory,
  type OfferSort,
} from "../features/offers/model/offer";
import { searchOffers } from "./offer-search";

export const catalogueCategories: {
  id: OfferCategory;
  label: string;
  image?: string;
}[] = [
  {
    id: "ready",
    label: "Готовая еда",
    image: "/images/food/chicken-quinoa-bowl.webp",
  },
  {
    id: "bakery",
    label: "Выпечка",
    image: "/images/food/chocolate-croissant.webp",
  },
  {
    id: "desserts",
    label: "Десерты",
    image: "/images/food/red-velvet-cake.webp",
  },
  { id: "soups", label: "Супы", image: "/images/food/tom-yum.webp" },
  { id: "sushi", label: "Роллы", image: "/images/food/sushi-rolls.webp" },
  {
    id: "salads",
    label: "Салаты",
    image: "/images/food/vegetable-quinoa-salad.webp",
  },
  {
    id: "fruits",
    label: "Фрукты и овощи",
    image: "/images/food/seasonal-fruit-box.webp",
  },
  {
    id: "dairy",
    label: "Молочные продукты",
    image: "/images/food/yogurt-cottage-cheese-set.webp",
  },
  {
    id: "meat",
    label: "Мясо и рыба",
    image: "/images/food/beef-dinner-set.webp",
  },
  {
    id: "groceries",
    label: "Бакалея",
    image: "/images/food/pantry-groceries-set.webp",
  },
  {
    id: "drinks",
    label: "Напитки",
    image: "/images/food/fruit-juice-set.webp",
  },
];
export const sortOptions: {
  value: OfferSort;
  label: string;
  description: string;
}[] = [
  {
    value: "recommended",
    label: "По умолчанию",
    description: "При поиске — сначала самые близкие совпадения",
  },
  {
    value: "price",
    label: "Сначала дешевле",
    description: "От меньшей цены к большей",
  },
  {
    value: "ending",
    label: "Скоро закончатся",
    description: "По времени окончания предложения",
  },
  {
    value: "discount",
    label: "Больше скидка",
    description: "От большей скидки к меньшей",
  },
];
import {
  PRICE_LIMIT,
  normalizePriceRange,
  type CatalogueFilters,
} from "../features/catalogue/model/filters";

export {
  PRICE_LIMIT,
  type CatalogueFilters,
} from "../features/catalogue/model/filters";

/** A dish stays in its broad category and can also appear in a specific section. */
export function matchesOfferCategory(offer: Offer, category: string) {
  return (
    category === "all" ||
    offer.category === category ||
    offer.subcategory === category
  );
}

export function filterOffers(
  offers: Offer[],
  filters: CatalogueFilters,
  favorites: string[],
  now: number,
) {
  const price = normalizePriceRange(filters.min ?? 0, filters.max);
  return sortOffers(
    searchOffers(offers, filters.q).filter((offer) => {
      const end = Date.parse(offer.endsAt);
      return (
        end > now &&
        offer.quantityLeft > 0 &&
        (!filters.favorites || favorites.includes(offer.id)) &&
        matchesOfferCategory(offer, filters.category) &&
        (!filters.district || offer.district === filters.district) &&
        offer.price >= price.min &&
        offer.price <= price.max &&
        (!filters.now || Date.parse(offer.pickupStartsAt) <= now) &&
        (!filters.soon || end - now <= 2 * 3_600_000)
      );
    }),
    filters.sort,
  );
}

export function matchesOfferQuery(offer: Offer, query: string) {
  return searchOffers([offer], query).length > 0;
}

/** Each category counts matches under every other active filter. */
export function offersForCategories(
  offers: Offer[],
  filters: CatalogueFilters,
  favorites: string[],
  now: number,
) {
  return filterOffers(offers, { ...filters, category: "all" }, favorites, now);
}

export function catalogueEmptyState(
  offers: Offer[],
  filters: CatalogueFilters,
  favorites: string[],
  now: number,
) {
  const available = offers.filter(
    (offer) => Date.parse(offer.endsAt) > now && offer.quantityLeft > 0,
  );
  if (filters.favorites) {
    if (!favorites.length)
      return {
        title: "Здесь будет ваше любимое",
        description:
          "Нажмите на сердечко рядом с блюдом — оно сохранится здесь, в этом браузере.",
        action: "all" as const,
      };
    if (!available.some((offer) => favorites.includes(offer.id)))
      return {
        title: "Сохранённые предложения недоступны",
        description:
          "Завершённые и недоступные предложения находятся в архиве ниже. Их можно посмотреть или удалить из избранного.",
        action: "all" as const,
      };
    return {
      title: "Избранное не подходит под фильтры",
      description:
        "В избранном есть доступные блюда. Уберите ограничения поиска, бюджета, района или категории, чтобы увидеть их.",
      action: "filters" as const,
    };
  }
  const constrained =
    !!filters.q ||
    filters.category !== "all" ||
    !!filters.district ||
    (filters.min ?? 0) > 0 ||
    filters.max !== PRICE_LIMIT ||
    filters.soon ||
    filters.now ||
    filters.nearby;
  if (!available.length && !constrained)
    return {
      title: "Пока нет доступных предложений",
      description:
        "Предложения закончились или не подходят под фильтры. Попробуйте изменить условия поиска.",
      action: null,
    };
  return {
    title: "Ничего не нашлось",
    description: filters.q
      ? `По запросу «${filters.q}» с выбранными фильтрами нет предложений. Попробуйте другое название или уберите одно из условий.`
      : "Попробуйте увеличить бюджет или выбрать другой район.",
    action: "all" as const,
  };
}

export function categoryCounts(offers: Offer[]) {
  return catalogueCategories.map((category) => ({
    ...category,
    count: offers.filter((offer) => matchesOfferCategory(offer, category.id))
      .length,
  }));
}

// Only return to our catalogue; never accept a caller-provided external URL.
export function catalogueReturnPath(value: string | null | undefined) {
  if (!value) return "/offers";
  try {
    const url = new URL(value, "https://damtap.local");
    return url.origin === "https://damtap.local" && url.pathname === "/offers"
      ? `${url.pathname}${url.search}`
      : "/offers";
  } catch {
    return "/offers";
  }
}
