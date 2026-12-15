"use client";
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
/** One refresh per active route every minute, and on return after a minute away. */
export default function useDataRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    let last = Date.now();
    function refresh() {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000)
        return;
      last = Date.now();
      startTransition(() => router.refresh());
    }
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [router]);
  return pending;
}
