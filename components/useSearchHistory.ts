"use client";

import { useMemo, useSyncExternalStore } from "react";
import { readSearchHistory, withRecentSearch } from "@/lib/search-history";

const key = "damtap-search-history";
const changed = "damtap-search-history-changed";
let inMemory: string | null = null;
function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) notify();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changed, notify);
  };
}

function snapshot() {
  if (inMemory !== null) return inMemory;
  try {
    return localStorage.getItem(key) || "[]";
  } catch {
    return "[]";
  }
}
const serverSnapshot = () => "[]";
function save(history: string[]) {
  const raw = JSON.stringify(history);
  try {
    localStorage.setItem(key, raw);
    inMemory = null;
  } catch {
    inMemory = raw;
  }
  window.dispatchEvent(new Event(changed));
}

export default function useSearchHistory() {
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const history = useMemo(() => readSearchHistory(raw), [raw]);
  return {
    history,
    remember: (query: string) => {
      if (query.trim())
        save(withRecentSearch(readSearchHistory(snapshot()), query));
    },
    clear: () => save([]),
  };
}
