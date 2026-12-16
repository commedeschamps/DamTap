export const SEARCH_HISTORY_LIMIT = 6;
const clean = (query: string) => query.trim().replace(/\s+/g, " ");
const key = (query: string) =>
  clean(query).toLocaleLowerCase("ru").replaceAll("ё", "е");

export function readSearchHistory(raw: string): string[] {
  try {
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    const seen = new Set<string>();
    return values
      .filter((value): value is string => {
        if (
          typeof value !== "string" ||
          !clean(value) ||
          clean(value).length > 120 ||
          seen.has(key(value))
        )
          return false;
        seen.add(key(value));
        return true;
      })
      .map(clean)
      .slice(0, SEARCH_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function withRecentSearch(history: string[], query: string) {
  const value = clean(query);
  if (!value || value.length > 120) return history;
  return [value, ...history.filter((item) => key(item) !== key(value))].slice(
    0,
    SEARCH_HISTORY_LIMIT,
  );
}
