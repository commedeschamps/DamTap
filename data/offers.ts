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
  distanceKm: number;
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

export type OfferSort = "recommended" | "price" | "ending" | "discount";

export function sortOffers(offers: Offer[], sort: OfferSort): Offer[] {
  const sorted = [...offers];
  switch (sort) {
    case "price": return sorted.sort((a, b) => a.price - b.price);
    case "ending": return sorted.sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt));
    case "discount": return sorted.sort((a, b) => (a.oldPrice > 0 ? a.price / a.oldPrice : 1) - (b.oldPrice > 0 ? b.price / b.oldPrice : 1));
    default: return sorted;
  }
}

const startedAt = Date.now();
const durationHours = [2.3, 5.7, 3.5, 1.2, 4.1, 2, 3.5, 1, 3, 4.5, 2.5, 5, 3.8, 2.8, 4, 3.2, 2.6, 3.1, 4.6, 2.4];
export const DEMO_SESSION_LIFETIME_MS = Math.max(...durationHours) * 3_600_000;
const expiresIn = (hours: number) => new Date(startedAt + hours * 3_600_000).toISOString();
const pickupStartsAt = expiresIn(0.25);

export const offers: Offer[] = [
  { id: "1", title: "Круассан с шоколадом", venue: "Пекарня Le Pain", category: "bakery", district: "Есильский район", address: "ул. Достык, 5", image: "/images/food/chocolate-croissant.webp", imageIsGenerated: true, distanceKm: 0.8, price: 750, oldPrice: 1900, endsAt: expiresIn(durationHours[0]), pickupStartsAt, pickupInstructions: "Выдача у стойки пекарни, вход со стороны улицы. Возьмите сумку для выпечки.", quantityLeft: 4, allergens: ["Глютен", "Молоко", "Яйца", "Орехи"] },
  { id: "2", title: "Боул с курицей и киноа", venue: "Green Kitchen", category: "ready", district: "Нуринский район", address: "просп. Кабанбай батыра, 11", image: "/images/food/chicken-quinoa-bowl.webp", imageIsGenerated: true, distanceKm: 1.2, price: 1200, oldPrice: 2400, endsAt: expiresIn(durationHours[1]), pickupStartsAt, pickupInstructions: "Подойдите к кассе кафе через главный вход. Боул выдаётся в контейнере.", quantityLeft: 5, allergens: ["Соя", "Кунжут"] },
  { id: "3", title: "Том ям (остаток порций)", venue: "Sapa Asian Food", category: "ready", subcategory: "soups", district: "Сарыаркинский район", address: "ул. Кенесары, 24", image: "/images/food/tom-yum.webp", imageIsGenerated: true, distanceKm: 0.6, price: 1500, oldPrice: 2500, endsAt: expiresIn(durationHours[2]), pickupStartsAt, pickupInstructions: "Заберите суп у стойки выдачи в зале. Упаковка для супа включена.", quantityLeft: 3, allergens: ["Ракообразные", "Рыба", "Молоко"] },
  { id: "4", title: "Сет роллов (вечерний)", venue: "Sushi Time", category: "ready", subcategory: "sushi", district: "Алматинский район", address: "просп. Тауелсиздик, 18", image: "/images/food/sushi-rolls.webp", imageIsGenerated: true, distanceKm: 1.5, price: 2200, oldPrice: 4400, endsAt: expiresIn(durationHours[3]), pickupStartsAt, pickupInstructions: "Вход с проспекта, выдача у кассы. Роллы упакованы для самовывоза.", quantityLeft: 2, allergens: ["Рыба", "Молоко", "Соя", "Глютен"] },
  { id: "5", title: "Торт «Красный бархат»", venue: "Sweet Day", category: "bakery", subcategory: "desserts", district: "Есильский район", address: "ул. Сыганак, 14", image: "/images/food/red-velvet-cake.webp", imageIsGenerated: true, distanceKm: 0.9, price: 1000, oldPrice: 2500, endsAt: expiresIn(durationHours[4]), pickupStartsAt, pickupInstructions: "Обратитесь к продавцу у витрины кондитерской. Для торта подготовлена коробка.", quantityLeft: 6, allergens: ["Глютен", "Молоко", "Яйца"] },
  { id: "6", title: "Самса с говядиной, 4 шт.", venue: "Пекарня «Дастархан»", category: "bakery", district: "Байконырский район", address: "просп. Республики, 28", image: "/images/food/beef-samsa.webp", imageIsGenerated: true, distanceKm: 0.6, price: 1000, oldPrice: 2000, endsAt: expiresIn(durationHours[5]), pickupStartsAt, pickupInstructions: "Вход со стороны проспекта, выдача у прилавка. Возьмите сумку для упаковки.", quantityLeft: 7, allergens: ["Глютен", "Яйца", "Кунжут"] },
  { id: "7", title: "Овощной салат с киноа", venue: "Кафе «Росток»", category: "ready", subcategory: "salads", district: "Есильский район", address: "ул. Туркестан, 16", image: "/images/food/vegetable-quinoa-salad.webp", imageIsGenerated: true, distanceKm: 2.4, price: 1300, oldPrice: 2600, endsAt: expiresIn(durationHours[6]), pickupStartsAt, pickupInstructions: "Подойдите к стойке кафе на первом этаже. Салат выдаётся в закрытом контейнере.", quantityLeft: 4, allergens: ["Горчица"] },
  { id: "8", title: "Суп с морепродуктами", venue: "Кафе «Лемонграсс»", category: "ready", subcategory: "soups", district: "Алматинский район", address: "просп. Абылай хана, 8", image: "/images/food/seafood-soup.webp", imageIsGenerated: true, distanceKm: 1.8, price: 1700, oldPrice: 3400, endsAt: expiresIn(durationHours[7]), pickupStartsAt, pickupInstructions: "Вход со двора, выдача у администратора кафе. Упаковка для супа включена.", quantityLeft: 3, allergens: ["Рыба", "Ракообразные"] },
  { id: "9", title: "Фруктовый набор", venue: "Фруктовая лавка", category: "fruits", district: "Нуринский район", address: "ул. Сарайшык, 9", image: "/images/food/seasonal-fruit-box.webp", imageIsGenerated: true, distanceKm: 1.1, price: 1100, oldPrice: 2200, endsAt: expiresIn(durationHours[8]), pickupStartsAt, pickupInstructions: "Заберите готовый пакет у продавца. Состав набора уточняется при выдаче.", quantityLeft: 5, allergens: [] },
  { id: "10", title: "Йогурты и творог — набор", venue: "Молочная лавка", category: "dairy", district: "Алматинский район", address: "ул. Куйши Дина, 14", image: "/images/food/yogurt-cottage-cheese-set.webp", imageIsGenerated: true, distanceKm: 1.6, price: 1400, oldPrice: 2800, endsAt: expiresIn(durationHours[9]), pickupStartsAt, pickupInstructions: "Подойдите к холодильной витрине и назовите набор. Условия хранения уточните у продавца.", quantityLeft: 4, allergens: ["Молоко"] },
  { id: "11", title: "Мясной набор для ужина", venue: "Мясная лавка", category: "meat", district: "Сарыаркинский район", address: "ул. Бейбитшилик, 27", image: "/images/food/beef-dinner-set.webp", imageIsGenerated: true, distanceKm: 2.1, price: 2300, oldPrice: 4600, endsAt: expiresIn(durationHours[10]), pickupStartsAt, pickupInstructions: "Выдача у прилавка. Состав и условия хранения набора уточняются перед получением.", quantityLeft: 2, allergens: [] },
  { id: "12", title: "Бакалейный набор", venue: "Магазин «У дома»", category: "groceries", district: "Байконырский район", address: "ул. Иманова, 19", image: "/images/food/pantry-groceries-set.webp", imageIsGenerated: true, distanceKm: 0.9, price: 1600, oldPrice: 3200, endsAt: expiresIn(durationHours[11]), pickupStartsAt, pickupInstructions: "Готовый набор находится у кассы. Проверьте состав и маркировку при получении.", quantityLeft: 6, allergens: ["Глютен"] },
  { id: "13", title: "Набор фруктовых напитков", venue: "Кафе «Свежесть»", category: "drinks", district: "Нуринский район", address: "ул. Сыганак, 23", image: "/images/food/fruit-juice-set.webp", imageIsGenerated: true, distanceKm: 1.3, price: 1200, oldPrice: 2400, endsAt: expiresIn(durationHours[12]), pickupStartsAt, pickupInstructions: "Заберите напитки у барной стойки. Упаковка включена в демо-предложение.", quantityLeft: 7, allergens: [] },
  { id: "14", title: "Овощи для домашнего ужина", venue: "Овощная лавка", category: "fruits", district: "Сарыаркинский район", address: "просп. Сарыарка, 31", image: "/images/food/fresh-vegetable-box.webp", imageIsGenerated: true, distanceKm: 1.9, price: 1350, oldPrice: 2700, endsAt: expiresIn(durationHours[13]), pickupStartsAt, pickupInstructions: "Обратитесь к продавцу за готовым пакетом овощей. Состав набора может отличаться.", quantityLeft: 3, allergens: [] },
  { id: "15", title: "Молочный набор для завтрака", venue: "Лавка «Доброе утро»", category: "dairy", district: "Байконырский район", address: "ул. Кенесары, 48", image: "/images/food/dairy-breakfast-set.webp", imageIsGenerated: true, distanceKm: 0.7, price: 1250, oldPrice: 2500, endsAt: expiresIn(durationHours[14]), pickupStartsAt, pickupInstructions: "Выдача у кассы магазина. Проверьте состав и рекомендации по хранению на упаковке.", quantityLeft: 5, allergens: ["Молоко"] },
  { id: "16", title: "Напитки к обеду — набор", venue: "Кафе «Пауза»", category: "drinks", district: "Алматинский район", address: "ул. Петрова, 8", image: "/images/food/iced-tea-set.webp", imageIsGenerated: true, distanceKm: 2.2, price: 1500, oldPrice: 3000, endsAt: expiresIn(durationHours[15]), pickupStartsAt, pickupInstructions: "Подойдите к стойке кафе и назовите набор напитков. Состав уточняется при выдаче.", quantityLeft: 4, allergens: [] },
  { id: "17", title: "Пицца «Маргарита»", venue: "Пиццерия «Тесто»", category: "ready", district: "Нуринский район", address: "ул. Туркестан, 28", image: "/images/food/margherita-pizza.webp", imageIsGenerated: true, distanceKm: 1.4, price: 1600, oldPrice: 3200, endsAt: expiresIn(durationHours[16]), pickupStartsAt, pickupInstructions: "Подойдите к стойке выдачи. Пицца упакована в коробку для самовывоза.", quantityLeft: 3, allergens: ["Глютен", "Молоко"] },
  { id: "18", title: "Паста с курицей и грибами", venue: "Кафе «Обед»", category: "ready", district: "Алматинский район", address: "просп. Бауыржан Момышулы, 11", image: "/images/food/creamy-chicken-pasta.webp", imageIsGenerated: true, distanceKm: 1.7, price: 1450, oldPrice: 2900, endsAt: expiresIn(durationHours[17]), pickupStartsAt, pickupInstructions: "Заберите пасту у кассы кафе. Порция выдаётся в закрытом контейнере.", quantityLeft: 5, allergens: ["Глютен", "Молоко"] },
  { id: "19", title: "Классический чизкейк", venue: "Кондитерская «Сливки»", category: "bakery", subcategory: "desserts", district: "Нуринский район", address: "ул. Сарайшык, 18", image: "/images/food/classic-cheesecake.webp", imageIsGenerated: true, distanceKm: 1.2, price: 1150, oldPrice: 2300, endsAt: expiresIn(durationHours[18]), pickupStartsAt, pickupInstructions: "Обратитесь к продавцу у витрины. Кусочек чизкейка упакуют в коробку.", quantityLeft: 4, allergens: ["Глютен", "Молоко", "Яйца"] },
  { id: "20", title: "Чечевичный суп", venue: "Кафе «Тёплый обед»", category: "ready", subcategory: "soups", district: "Сарыаркинский район", address: "просп. Женис, 25", image: "/images/food/red-lentil-soup.webp", imageIsGenerated: true, distanceKm: 0.9, price: 900, oldPrice: 1800, endsAt: expiresIn(durationHours[19]), pickupStartsAt, pickupInstructions: "Выдача у стойки кафе. Суп находится в контейнере с плотно закрытой крышкой.", quantityLeft: 6, allergens: [] },
];

/** Сроки демонстрационных предложений относительно начала сессии. */
export function getOffers(now = Date.now()): Offer[] {
  return offers.map((offer, index) => ({
    ...offer,
    pickupStartsAt: new Date(now + 15 * 60_000).toISOString(),
    endsAt: new Date(now + durationHours[index] * 3_600_000).toISOString(),
  }));
}
