"use client";
import { useEffect, useState } from "react";

export default function useAccountClock(boundaries: string[] = []) {
  const [now, setNow] = useState(0);
  const key = boundaries.join(",");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const dates = key.split(",").map(Date.parse).filter(Number.isFinite);
    const tick = () => {
      clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const next = Math.min(
        current + 60_000,
        ...dates.filter((date) => date > current),
      );
      timer = setTimeout(tick, next - current);
    };
    const visible = () => {
      if (document.visibilityState === "visible") tick();
    };
    timer = setTimeout(tick, 0);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [key]);
  return now;
}
