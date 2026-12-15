"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/client";
import { loadHomeCatalogue } from "../../offers/api/home";
import { fetchCataloguePage } from "./fetchPage";
import type { OfferPageData } from "../../offers/api/decoder";
import type { Coordinates } from "../model/filters";

// The home islands share a streamed snapshot and one background request.
type Snapshot = OfferPageData & { initialNow?: number };
export type HomeSnapshot = Promise<Snapshot | null>;

type PageState<T> = {
  query: string | null;
  data: T | Snapshot;
  error: string;
  refreshError: string;
  version: number;
};

export default function useCatalogue<T extends OfferPageData | HomeSnapshot>(
  query: string | null,
  initialQuery: string | null,
  initialPage: T,
  origin: Coordinates | null = null,
  enabled = true,
) {
  const latitude = origin?.latitude;
  const longitude = origin?.longitude;
  const key = origin
    ? `${query}:${origin.latitude}:${origin.longitude}`
    : query;

  const [state, setState] = useState<PageState<T>>({
    query: initialQuery,
    data: initialPage,
    error: "",
    refreshError: "",
    version: 0,
  });
  const [refresh, setRefresh] = useState(0);
  const pending = useRef(false);
  const initial = key === initialQuery && refresh === 0;

  useEffect(() => {
    if (!enabled || initial) return;
    const controller = new AbortController();
    pending.current = true;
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
        if (controller.signal.aborted) return;
        pending.current = false;
        setState({
          query: key,
          data,
          error: "",
          refreshError: "",
          version: refresh,
        });
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        pending.current = false;
        const message =
          cause instanceof ApiError
            ? cause.message
            : "Не удалось загрузить предложения.";
        setState((previous) => {
          if (previous.query === key && !previous.error) {
            return { ...previous, version: refresh, refreshError: message };
          }
          if (key === initialQuery) {
            return {
              query: key,
              data: initialPage,
              version: refresh,
              error: "",
              refreshError: message,
            };
          }
          return {
            query: key,
            data: initialPage,
            version: refresh,
            error: message,
            refreshError: "",
          };
        });
      },
    );
    return () => {
      pending.current = false;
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
    initial,
  ]);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;

    function schedule() {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(update, 60_000);
    }
    function update() {
      if (!document.hidden && !pending.current)
        setRefresh((value) => value + 1);
      schedule();
    }
    function start() {
      if (disposed) return;
      schedule();
      document.addEventListener("visibilitychange", update);
      window.addEventListener("online", update);
    }
    if ("then" in initialPage) void initialPage.then(start);
    else start();

    return () => {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
    };
  }, [enabled, initialPage]);

  const current = !initial && state.query === key;
  const fallback = key === initialQuery && !current;
  return {
    refreshing:
      !initial && (fallback || (current && state.version !== refresh)),
    data: fallback ? initialPage : state.data,
    loading: !fallback && !current,
    error: current ? state.error : "",
    refreshError: current ? state.refreshError : "",
    retry: () => setRefresh((value) => value + 1),
  };
}
