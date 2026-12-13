"use client";
import { useEffect, useState } from "react";
import { ApiError, requestApi } from "../../../shared/api/client";
import { readOfferPage, type OfferPageData } from "../../offers/api/decoder";
import type { Coordinates } from "../model/filters";
export default function useCatalogue(query: string, initialQuery: string, initialPage: OfferPageData, origin: Coordinates | null = null, enabled = true) {
  const latitude = origin?.latitude, longitude = origin?.longitude;
  const key = origin ? `${query}:${origin.latitude}:${origin.longitude}` : query;
  const [state, setState] = useState({ query: initialQuery, data: initialPage, error: "", version: 0 });
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!enabled || key === initialQuery && refresh === 0) return;
    const controller = new AbortController();
    let active = true;
    void requestApi(`/api/v2/offers?${query}`, readOfferPage, { signal: controller.signal, headers: latitude === undefined || longitude === undefined ? undefined : { "X-User-Latitude": String(latitude), "X-User-Longitude": String(longitude) } }).then(
      data => { if (active) setState({ query: key, data, error: "", version: refresh }); },
      (cause: unknown) => { if (active) setState({ query: key, data: initialPage, version: refresh, error: cause instanceof ApiError ? cause.message : "Не удалось загрузить предложения." }); },
    );
    return () => { active = false; controller.abort(); };
  }, [query, key, latitude, longitude, enabled, refresh, initialPage, initialQuery]);
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") setRefresh(value => value + 1); }, 60_000);
    const visible = () => { if (document.visibilityState === "visible") setRefresh(value => value + 1); };
    document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, []);
  const initial = key === initialQuery && refresh === 0;
  return { refreshing: !initial && state.query === key && state.version !== refresh, data: initial ? initialPage : state.data, loading: !initial && state.query !== key, error: !initial && state.query === key && state.error, retry: () => setRefresh(value => value + 1) };
}
