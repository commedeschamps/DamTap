"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Coordinates } from "../model/filters";

/** Explicit, one-shot permission request. No watchPosition, URL or persistent storage. */
export default function useGeolocation(active: boolean) {
  const [point, setPoint] = useState<Coordinates | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  const clear = useCallback(() => {
    generation.current++;
    setPoint(null);
    setPending(false);
    setError("");
  }, []);
  const previouslyActive = useRef(active);
  useEffect(() => {
    if (previouslyActive.current && !active) clear();
    previouslyActive.current = active;
  }, [active, clear]);
  const locate = (onSuccess: () => void) => {
    const request = ++generation.current;
    setError("");
    if (!navigator.geolocation) {
      setError("Геолокация недоступна в этом браузере.");
      return;
    }
    setPending(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (request !== generation.current) return;
        setPoint({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setPending(false);
        onSuccess();
      },
      (cause) => {
        if (request !== generation.current) return;
        setPending(false);
        setError(
          cause.code === 1
            ? "Доступ к геолокации запрещён. Разрешите его в настройках браузера или выберите район."
            : cause.code === 3
              ? "Не удалось определить местоположение вовремя. Попробуйте ещё раз."
              : "Местоположение недоступно. Попробуйте ещё раз или выберите район.",
        );
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  };
  return { point, pending, error, locate, clear };
}
