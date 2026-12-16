"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  catalogueRestoreY,
  forgetCataloguePosition,
  loadCataloguePosition,
} from "@/lib/catalogue-scroll";

export default function CatalogueScrollRestoration() {
  const pathname = usePathname();
  const previous = useRef(pathname);
  useEffect(() => {
    const from = previous.current;
    previous.current = pathname;
    if (pathname !== "/offers" || !from?.startsWith("/offers/")) return;
    const saved = loadCataloguePosition(
      window.location.pathname + window.location.search,
    );
    if (!saved) return;
    let frame = 0;
    const deadline = performance.now() + 1500;
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const stop = () => {
      cancelAnimationFrame(frame);
      events.forEach((event) => window.removeEventListener(event, cancel));
    };
    const cancel = () => {
      forgetCataloguePosition(saved.path);
      stop();
    };
    const restore = () => {
      const card = document.getElementById(`offer-${saved.offerId}`);
      if (!card && performance.now() < deadline) {
        frame = requestAnimationFrame(restore);
        return;
      }
      const details = card?.closest("details");
      if (details && !details.open) {
        details.open = true;
        frame = requestAnimationFrame(restore);
        return;
      }
      const y = catalogueRestoreY(
        saved,
        card ? card.getBoundingClientRect().top + window.scrollY : null,
        window.innerWidth,
      );
      stop();
      forgetCataloguePosition(saved.path);
      const focus =
        card?.querySelector<HTMLAnchorElement>("h3 a") ??
        card?.querySelector<HTMLAnchorElement>("a") ??
        document.getElementById("catalogue-results-title");
      focus?.focus({ preventScroll: true });
      window.scrollTo({ top: y, behavior: "instant" });
    };
    events.forEach((event) =>
      window.addEventListener(event, cancel, { passive: true }),
    );
    // Wait for the route layout, including local favorites hydration.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(restore);
    });
    return stop;
  }, [pathname]);
  return null;
}
