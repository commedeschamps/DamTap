"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Reserve the composition even when the browser would eagerly fetch every
// stacked slide. Once loaded the illustration stays mounted during swipes.
export default function DeferredScene({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "500px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={className}
    >
      {visible ? children : null}
    </div>
  );
}
