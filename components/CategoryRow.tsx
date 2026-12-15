"use client";

import styles from "./CategoryRow.module.css";
import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Offer, OfferCategory } from "@/features/offers/model/offer";
import { categoryCounts } from "@/lib/catalogue";
import { offerImageProps } from "@/lib/offer-images";

const featuredIds: OfferCategory[] = ["bakery", "ready", "desserts", "drinks"];
const countPlural = new Intl.PluralRules("ru");
const countWords = {
  one: "предложение",
  few: "предложения",
  many: "предложений",
  other: "предложения",
  zero: "предложений",
  two: "предложения",
};

export { catalogueCategories as categories } from "@/lib/catalogue";

const scrollButton = [
  "category-scroll grid size-control place-items-center",
  "rounded-pill border border-control-border bg-white",
  "text-primary-dark enabled:hover:bg-green-soft",
  "last:order-1",
].join(" ");

export default function CategoryRow({
  offers,
  counts,
  selected,
  onSelect,
}: {
  offers: Offer[];
  counts?: Record<string, number>;
  selected: OfferCategory | "all";
  onSelect: (id: OfferCategory | "all") => void;
}) {
  const rail = useRef<HTMLElement>(null);
  const [navigation, setNavigation] = useState({
    previous: false,
    next: false,
  });
  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    const sync = () =>
      setNavigation((current) => {
        const next = {
          previous: element.scrollLeft > 1,
          next:
            element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
        };
        return current.next === next.next && current.previous === next.previous
          ? current
          : next;
      });
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    element.addEventListener("scroll", sync, { passive: true });
    sync();
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", sync);
    };
  }, [offers.length, counts]);
  function scroll(direction: number) {
    const element = rail.current;
    if (element)
      element.scrollBy({
        left: direction * element.clientWidth * 0.8,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  const categories = categoryCounts(offers).map((item) => ({
    ...item,
    count: counts ? (counts[item.id] ?? 0) : item.count,
  }));
  const featured = featuredIds
    .map((id) => categories.find((category) => category.id === id))
    .filter(
      (category): category is typeof category & { image: string } =>
        !!category?.image && category.count > 0,
    );
  if (!featured.length) return null;
  return (
    <div className="category-discovery page-container mt-4 flex items-center gap-3 phone:mt-3">
      {(navigation.next || navigation.previous) && (
        <div className="category-controls hidden tablet:contents">
          <button
            className={scrollButton}
            disabled={!navigation.previous}
            onClick={() => scroll(-1)}
            aria-label="Предыдущие категории"
          >
            <ArrowLeft
              size={18}
              aria-hidden="true"
            />
          </button>
          <button
            className={scrollButton}
            disabled={!navigation.next}
            onClick={() => scroll(1)}
            aria-label="Следующие категории"
          >
            <ArrowRight
              size={18}
              aria-hidden="true"
            />
          </button>
        </div>
      )}
      <nav
        ref={rail}
        className={[
          "categories grid min-w-0 flex-1 auto-cols-fr grid-flow-col gap-4",
          "phone:grid-flow-row phone:grid-cols-2 phone:gap-2",
          styles.categories,
        ].join(" ")}
        aria-label="Категории продуктов"
      >
        {featured.map(({ id, label, count, image }) => (
          <button
            key={id}
            className={[
              "category flex min-w-0 snap-start items-center gap-4",
              "rounded-card border border-border bg-white",
              "p-3 text-left hover:border-primary hover:bg-sage",
              "aria-pressed:border-primary aria-pressed:bg-sage",
              "phone:gap-2 phone:p-2 narrow:flex-col narrow:text-center",
              styles.category,
            ].join(" ")}
            aria-pressed={selected === id}
            onClick={() => onSelect(selected === id ? "all" : id)}
          >
            <span
              className={[
                "category-photo relative aspect-square w-15 flex-none",
                "overflow-hidden rounded-button bg-surface-subtle",
                "phone:w-10 [&_img]:object-cover",
              ].join(" ")}
            >
              <Image
                {...offerImageProps(image)}
                alt=""
                fill
                sizes="(max-width: 767px) 40px, 60px"
              />
            </span>
            <span className="category-copy grid max-w-full min-w-0 gap-1 wrap-anywhere phone:gap-0">
              <strong className="text-card leading-(--leading-ui) phone:text-label">
                {label}
              </strong>
              <small className="text-meta text-muted-readable phone:text-caption">{`${count} ${countWords[countPlural.select(count)]}`}</small>
            </span>
          </button>
        ))}
      </nav>
    </div>
  );
}
