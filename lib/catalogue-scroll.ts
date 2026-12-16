const prefix = "damtap-catalogue-position:";
const lifetime = 60 * 60_000;
const memory = new Map<string, CataloguePosition>();

export type CataloguePosition = {
  path: string;
  offerId: string;
  scrollY: number;
  cardTop: number | null;
  width: number;
  savedAt: number;
};

export function canonicalCataloguePath(path: string) {
  try {
    const url = new URL(path, "https://damtap.local");
    if (url.origin !== "https://damtap.local" || url.pathname !== "/offers")
      return null;
    url.searchParams.sort();
    return url.pathname + url.search;
  } catch {
    return null;
  }
}

export function readCataloguePosition(
  raw: string | null,
  now: number,
): CataloguePosition | null {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (
      !value ||
      typeof value !== "object" ||
      !("path" in value) ||
      !("offerId" in value) ||
      !("scrollY" in value) ||
      !("cardTop" in value) ||
      !("width" in value) ||
      !("savedAt" in value) ||
      typeof value.path !== "string" ||
      canonicalCataloguePath(value.path) !== value.path ||
      typeof value.offerId !== "string" ||
      !value.offerId ||
      value.offerId.length > 100 ||
      typeof value.scrollY !== "number" ||
      !Number.isFinite(value.scrollY) ||
      value.scrollY < 0 ||
      !(
        value.cardTop === null ||
        (typeof value.cardTop === "number" && Number.isFinite(value.cardTop))
      ) ||
      typeof value.width !== "number" ||
      !Number.isFinite(value.width) ||
      value.width <= 0 ||
      typeof value.savedAt !== "number" ||
      !Number.isFinite(value.savedAt) ||
      value.savedAt > now ||
      now - value.savedAt > lifetime
    )
      return null;
    return {
      path: value.path,
      offerId: value.offerId,
      scrollY: value.scrollY,
      cardTop: value.cardTop,
      width: value.width,
      savedAt: value.savedAt,
    };
  } catch {
    return null;
  }
}

export function catalogueRestoreY(
  position: CataloguePosition,
  cardDocumentTop: number | null,
  width: number,
) {
  if (cardDocumentTop === null || position.cardTop === null)
    return position.scrollY;
  return Math.max(
    0,
    cardDocumentTop - (position.width === width ? position.cardTop : 96),
  );
}

export function rememberOfferNavigation(
  offerId: string,
  event: Pick<
    MouseEvent,
    "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"
  >,
) {
  if (
    window.location.pathname !== "/offers" ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const path = canonicalCataloguePath(
    window.location.pathname + window.location.search,
  );
  if (!path) return;
  const card = document.getElementById(`offer-${offerId}`);
  const position: CataloguePosition = {
    path,
    offerId,
    scrollY: window.scrollY,
    cardTop: card?.getBoundingClientRect().top ?? null,
    width: window.innerWidth,
    savedAt: Date.now(),
  };
  memory.delete(path);
  memory.set(path, position);
  if (memory.size > 12) memory.delete(memory.keys().next().value!);
  try {
    sessionStorage.setItem(prefix + path, JSON.stringify(position));
    const keys = Object.keys(sessionStorage).filter((key) =>
      key.startsWith(prefix),
    );
    if (keys.length > 12) {
      keys.sort(
        (a, b) =>
          (readCataloguePosition(sessionStorage.getItem(a), Date.now())
            ?.savedAt ?? 0) -
          (readCataloguePosition(sessionStorage.getItem(b), Date.now())
            ?.savedAt ?? 0),
      );
      keys
        .slice(0, keys.length - 12)
        .forEach((key) => sessionStorage.removeItem(key));
    }
  } catch {
    /* In-memory restoration remains available when storage is blocked. */
  }
}

export function loadCataloguePosition(path: string) {
  const canonical = canonicalCataloguePath(path);
  if (!canonical) return null;
  let stored: CataloguePosition | null = null;
  try {
    stored = readCataloguePosition(
      sessionStorage.getItem(prefix + canonical),
      Date.now(),
    );
  } catch {
    /* Optional browser storage. */
  }
  const result =
    stored ??
    readCataloguePosition(
      JSON.stringify(memory.get(canonical) ?? null),
      Date.now(),
    );
  return result?.path === canonical ? result : null;
}

export function forgetCataloguePosition(path: string) {
  memory.delete(path);
  try {
    sessionStorage.removeItem(prefix + path);
  } catch {
    /* Optional browser storage. */
  }
}
