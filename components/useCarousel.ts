"use client";

import { useEffect, useRef, useState, type HTMLAttributes } from "react";

export default function useCarousel(
  count: number,
  intervalMs: number,
  pauseOnAnyFocus = false,
) {
  const viewport = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [slide, setSlide] = useState({ index: 0, direction: 0 });
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(true);
  const index = slide.index < count ? slide.index : 0;
  const playing =
    count > 1 &&
    inView &&
    !paused &&
    !hovered &&
    !focused &&
    !touching &&
    !hidden &&
    !reduced;

  useEffect(() => {
    if (!viewport.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
    });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncVisibility = () => setHidden(document.hidden);
    const syncMotion = () => setReduced(preference.matches);
    syncVisibility();
    syncMotion();
    document.addEventListener("visibilitychange", syncVisibility);
    preference.addEventListener("change", syncMotion);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      preference.removeEventListener("change", syncMotion);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      setSlide({ index: (index + 1) % count, direction: 1 });
    }, intervalMs);
    return () => window.clearTimeout(timer);
    // Selecting even the current dot starts a full new interval.
  }, [playing, count, index, slide, intervalMs]);

  function select(target: number) {
    setSlide({
      index: (target + count) % count,
      direction: Math.sign(target - index),
    });
  }

  const interactions: HTMLAttributes<HTMLElement> = {
    onPointerEnter: (event) => {
      if (event.pointerType === "mouse") setHovered(true);
    },
    onPointerLeave: () => setHovered(false),
    onFocus: (event) =>
      setFocused(pauseOnAnyFocus || event.target.matches(":focus-visible")),
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    },
  };
  const swipe: HTMLAttributes<HTMLElement> = {
    onTouchStart: (event) => {
      const point = event.touches[0];
      touch.current =
        event.touches.length === 1
          ? { x: point.clientX, y: point.clientY }
          : null;
      setTouching(true);
    },
    onTouchCancel: () => {
      touch.current = null;
      setTouching(false);
    },
    onTouchEnd: (event) => {
      setTouching(false);
      const start = touch.current;
      touch.current = null;
      if (!start || count < 2) return;
      const dx = event.changedTouches[0].clientX - start.x;
      const dy = event.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy))
        select(index - Math.sign(dx));
    },
  };

  return {
    interactions,
    swipe: { ...swipe, ref: viewport },
    index,
    direction: slide.direction,
    playing,
    paused,
    reduced,
    select,
    setFocused,
    toggle: () => setPaused((value) => !value),
  };
}
