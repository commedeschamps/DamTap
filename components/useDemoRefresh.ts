"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { Offer } from "@/data/offers";

/** A long-open demo page should recover once its last offer expires. */
export default function useDemoRefresh(offers: Offer[], now: number) {
  const router = useRouter();
  const requested = useRef<number | null>(null);
  const deadline = Math.max(...offers.map(offer => Date.parse(offer.endsAt)));
  useEffect(() => {
    if (!Number.isFinite(deadline) || now < deadline || requested.current === deadline) return;
    requested.current = deadline;
    router.refresh();
  }, [deadline, now, router]);
}
