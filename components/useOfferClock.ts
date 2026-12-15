"use client";
import { useEffect, useState } from "react";
import type { Offer } from "@/features/offers/model/offer";
import { nextOfferChange } from "@/lib/offer-clock";

export default function useOfferClock(
  initialNow: number,
  offers: Offer | Offer[],
  countdown = false,
) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const next = nextOfferChange(
        Array.isArray(offers) ? offers : [offers],
        current,
        countdown,
      );
      if (next !== null)
        timer = setTimeout(tick, Math.min(next - current, 2_147_483_647));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    // Refresh a potentially stale server snapshot once, then sleep until a boundary.
    timer = setTimeout(tick, 0);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [offers, countdown]);
  return now;
}
