"use client";
import { useEffect, useState } from "react";
import { requestApi } from "@/shared/api/client";
import { readOfferPage } from "@/features/offers/api/decoder";
import type { Reservation } from "@/lib/api";

export default function useOfferPhotos(items: Reservation[]) {
  const key = Array.from(new Set(items.map((item) => item.offerId)))
    .sort()
    .join(",");
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    async function load() {
      const ids = key.split(",");
      const entries: [string, string][] = [];
      for (let start = 0; start < ids.length; start += 100) {
        const query = new URLSearchParams({
          size: "100",
          includeUnavailable: "true",
          ids: ids.slice(start, start + 100).join(","),
        });
        const page = await requestApi(
          "/api/v2/offers?" + query.toString(),
          readOfferPage,
          { signal: controller.signal },
        );
        entries.push(
          ...page.items.map((offer): [string, string] => [
            offer.id,
            offer.image,
          ]),
        );
      }
      if (!controller.signal.aborted) setPhotos(Object.fromEntries(entries));
    }
    void load().catch(() => undefined);
    return () => controller.abort();
  }, [key]);
  return photos;
}
