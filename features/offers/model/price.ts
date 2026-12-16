const priceFormat = new Intl.NumberFormat("ru-RU");
export function formatPrice(price: number): string {
  return `${priceFormat.format(price)} ₸`;
}

export function discountPercent(price: number, original: number) {
  if (
    !Number.isSafeInteger(price) ||
    !Number.isSafeInteger(original) ||
    price < 0 ||
    price >= original
  )
    return 0;
  return Math.min(
    price === 0 ? 100 : 99,
    Math.round((1 - price / original) * 100),
  );
}
