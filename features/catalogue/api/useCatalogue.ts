"use client";
import { useEffect, useState } from "react";
import { ApiError } from "../../../shared/api/client";
import { loadHomeCatalogue } from "../../offers/api/home";
import { fetchCataloguePage } from "./fetchPage";
import type { OfferPageData } from "../../offers/api/decoder";
import type { Coordinates } from "../model/filters";
// A null query requests the complete home selection rather than a filtered page.
export default function useCatalogue(
  query: string | null,
  initialQuery: string | null,
  initialPage: OfferPageData,
  origin: Coordinates | null = null,
  enabled = true,
) {
  const latitude = origin?.latitude,
    longitude = origin?.longitude;
  const key = origin
    ? `${query}:${origin.latitude}:${origin.longitude}`
    : query;
  const [state, setState] = useState({
    query: initialQuery,
    data: initialPage,
    error: "",
    version: 0,
  });
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!enabled || (key === initialQuery && refresh === 0)) return;
    const controller = new AbortController();
    let active = true;
    const fetchPage = (params: string) =>
      fetchCataloguePage(
        params,
        controller.signal,
        latitude === undefined || longitude === undefined
          ? null
          : { latitude, longitude },
        query === null,
      );
    const request =
      query === null ? loadHomeCatalogue(fetchPage) : fetchPage(query);
    void request.then(
      (data) => {
        if (active) setState({ query: key, data, error: "", version: refresh });
      },
      (cause: unknown) => {
        if (active)
          setState({
            query: key,
            data: initialPage,
            version: refresh,
            error:
              cause instanceof ApiError
                ? cause.message
                : "Не удалось загрузить предложения.",
          });
      },
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    query,
    key,
    latitude,
    longitude,
    enabled,
    refresh,
    initialPage,
    initialQuery,
  ]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible")
        setRefresh((value) => value + 1);
    }, 60_000);
    const visible = () => {
      if (document.visibilityState === "visible")
        setRefresh((value) => value + 1);
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  const initial = key === initialQuery && refresh === 0;
  return {
    refreshing: !initial && state.query === key && state.version !== refresh,
    data: initial ? initialPage : state.data,
    loading: !initial && state.query !== key,
    error: !initial && state.query === key && state.error,
    retry: () => setRefresh((value) => value + 1),
  };
}
