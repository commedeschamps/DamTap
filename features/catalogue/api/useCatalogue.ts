"use client";
import { useEffect, useState } from "react";
import { ApiError, requestApi } from "../../../shared/api/client";
import { readOfferPage, type OfferPageData } from "../../offers/api/decoder";
export default function useCatalogue(query: string, initialQuery: string, initialPage: OfferPageData) {
  const [state, setState] = useState({ query: initialQuery, data: initialPage, error: "", version: 0 });
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (query === initialQuery && refresh === 0) return;
    const controller = new AbortController();
    let active = true;
    void requestApi(`/api/v2/offers?${query}`, readOfferPage, { signal: controller.signal }).then(
      data => { if (active) setState({ query, data, error: "", version: refresh }); },
      (cause: unknown) => { if (active) setState({ query, data: initialPage, version: refresh, error: cause instanceof ApiError ? cause.message : "Не удалось загрузить предложения." }); },
    );
    return () => { active = false; controller.abort(); };
  }, [query, refresh, initialPage, initialQuery]);
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") setRefresh(value => value + 1); }, 60_000);
    const visible = () => { if (document.visibilityState === "visible") setRefresh(value => value + 1); };
    document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, []);
  const initial = query === initialQuery && refresh === 0;
  return { refreshing: !initial && state.query === query && state.version !== refresh, data: initial ? initialPage : state.data, loading: !initial && state.query !== query, error: !initial && state.query === query && state.error, retry: () => setRefresh(value => value + 1) };
}
