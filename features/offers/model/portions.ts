const portionPlural = new Intl.PluralRules("ru");
const portionWords: Record<string, string> = { one: "порция", few: "порции" };

export function portionLabel(quantity: number) {
  return `${quantity} ${portionWords[portionPlural.select(quantity)] ?? "порций"}`;
}
