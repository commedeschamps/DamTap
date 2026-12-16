import { useEffect, useState } from "react";
import type { Offer } from "../../offers/model/offer";
import type { Coordinates } from "../model/filters";
import { fetchCataloguePage } from "./fetchPage";

export function useSuggestions(
  params: string,
  origin: Coordinates | null,
  term: string,
) {
  const query = new URLSearchParams(params);
  query.set("page", "0");
  query.set("size", "4");
  query.set("q", term.slice(0, 200));
  const key =
    term && (query.get("nearby") !== "true" || origin) ? query.toString() : "";
  const [response, setResponse] = useState<{
    key: string;
    origin: Coordinates | null;
    items: Offer[];
    failed: boolean;
  }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetchCataloguePage(key, controller.signal, origin).then(
        ({ items }) => {
          if (!controller.signal.aborted)
            setResponse({ key, origin, items, failed: false });
        },
        () => {
          if (!controller.signal.aborted)
            setResponse({ key, origin, items: [], failed: true });
        },
      );
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, origin]);
  if (!key) return null;
  if (response?.key !== key || response.origin !== origin)
    return { items: [], status: "Ищем подсказки…" };
  return {
    items: response.items,
    status: response.failed
      ? "Подсказки недоступны. Нажмите «Найти», чтобы повторить поиск."
      : "",
  };
}
