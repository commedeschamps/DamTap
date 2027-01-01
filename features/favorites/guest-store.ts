import { readFavoriteIds, withFavoriteMembership } from "@/lib/favorites";

const key = "damtap-favorites";
const changed = "damtap-favorites-changed";
let inMemory: string | null = null;

export function subscribeGuest(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(changed, notify);
  };
}

export function guestSnapshot() {
  if (inMemory !== null) return inMemory;
  try {
    return localStorage.getItem(key) || "[]";
  } catch {
    return "[]";
  }
}
export const guestServerSnapshot = () => "[]";

function saveGuest(ids: string[]) {
  const next = JSON.stringify(ids);
  try {
    localStorage.setItem(key, next);
    inMemory = null;
    return true;
  } catch {
    inMemory = next;
    return false;
  } finally {
    window.dispatchEvent(new Event(changed));
  }
}

export function setGuestFavorite(id: string, selected: boolean) {
  return saveGuest(
    withFavoriteMembership(readFavoriteIds(guestSnapshot()), id, selected),
  );
}

function consumeGuestFavorites(ids: ReadonlySet<string>) {
  saveGuest(readFavoriteIds(guestSnapshot()).filter((id) => !ids.has(id)));
}

const imports = new Map<string, string[]>();

function importKey(subject: string) {
  return "damtap-favorites-import:" + encodeURIComponent(subject);
}

function saveImport(subject: string, ids: string[]) {
  const journal = importKey(subject);
  try {
    if (ids.length) localStorage.setItem(journal, JSON.stringify(ids));
    else localStorage.removeItem(journal);
    imports.delete(subject);
  } catch {
    imports.set(subject, ids);
  }
}

// Record who owns an in-flight import before sending a request. If the response
// is lost, the remaining IDs can only be retried by that account.
export function claimGuestFavorites(subject: string, validId: RegExp) {
  let claimed = imports.get(subject);
  if (!claimed) {
    try {
      claimed = readFavoriteIds(
        localStorage.getItem(importKey(subject)) ?? "[]",
      );
    } catch {
      claimed = [];
    }
  }
  const ids = readFavoriteIds(guestSnapshot()).filter((id) => validId.test(id));
  if (!ids.length) return claimed;
  const all = [...new Set([...claimed, ...ids])];
  saveImport(subject, all);
  consumeGuestFavorites(new Set(ids));
  return all;
}

export function finishGuestImport(subject: string, remaining: string[]) {
  saveImport(subject, remaining);
}
