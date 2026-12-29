"use client";
import { useEffect, useState } from "react";
import { reservationHistory } from "@/features/auth/reservation-api";
import {
  historyPageSize,
  lastHistoryPage,
} from "@/features/auth/reservation-input";
import { useSession } from "@/features/auth/Session";
import { ApiError } from "@/shared/api/client";
import type { Reservation } from "@/lib/api";

// The API currently paginates all statuses together. Resolve every page before
// deriving the active count or nearest pickup; never infer either from page one.
export default function useReservations(scope: "all" | "recent" = "all") {
  const { expire } = useSession();
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    items: Reservation[];
    error: boolean;
    loaded: boolean;
    version: number;
  }>({ items: [], error: false, loaded: false, version: 0 });
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const first = await reservationHistory(0, controller.signal);
      const items = [...first.items];
      const pages =
        scope === "recent"
          ? 1
          : Math.ceil(first.totalElements / historyPageSize);
      if (pages > lastHistoryPage + 1) throw new Error("History limit");
      for (let page = 1; page < pages; page++) {
        const next = await reservationHistory(page, controller.signal);
        items.push(...next.items);
      }
      if (!controller.signal.aborted)
        setState({
          items: Array.from(
            new Map(items.map((item) => [item.id, item])).values(),
          ),
          error: false,
          loaded: true,
          version: Date.now(),
        });
    }
    void load().catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) expire();
      else setState((previous) => ({ ...previous, error: true, loaded: true }));
    });
    return () => controller.abort();
  }, [revision, expire, scope]);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible")
        setRevision((value) => value + 1);
    };
    const timer = setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, []);
  return { ...state, reload: () => setRevision((value) => value + 1) };
}
