const priceFormat = new Intl.NumberFormat("ru-RU");
export function formatPrice(price: number): string { return `${priceFormat.format(price)} ₸`; }
