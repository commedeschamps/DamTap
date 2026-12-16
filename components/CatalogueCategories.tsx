"use client";

import { pressable } from "./ui/actions";
import styles from "./CatalogueCategories.module.css";
import { useEffect, useRef } from "react";
import {
  Apple,
  Beef,
  CakeSlice,
  Croissant,
  CupSoda,
  LayoutGrid,
  Milk,
  Package,
  Utensils,
} from "lucide-react";
import { catalogueCategories } from "@/lib/catalogue";
import type { OfferCategory } from "@/features/offers/model/offer";

const icons: Partial<Record<OfferCategory, typeof LayoutGrid>> = {
  ready: Utensils,
  bakery: Croissant,
  desserts: CakeSlice,
  fruits: Apple,
  dairy: Milk,
  meat: Beef,
  groceries: Package,
  drinks: CupSoda,
};

export default function CatalogueCategories({
  counts,
  selected,
  onSelect,
}: {
  counts: Record<string, number>;
  selected: string;
  onSelect: (category: string) => void;
}) {
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = rail.current;
    const active = element?.querySelector<HTMLButtonElement>(
      '[aria-pressed="true"]',
    );
    if (!element || !active) return;
    const bounds = element.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      element.scrollTo({
        left:
          element.scrollLeft +
          item.left -
          bounds.left -
          (element.clientWidth - item.width) / 2,
        behavior: "instant",
      });
    }
  }, [selected]);

  const categories = [
    { id: "all", label: "Все", Icon: LayoutGrid },
    ...catalogueCategories
      .filter((item) => Object.hasOwn(counts, item.id))
      .map((item) => ({ ...item, Icon: icons[item.id] ?? LayoutGrid })),
  ];
  return (
    <nav
      ref={rail}
      aria-label="Категории предложений"
      className={`catalogue-categories mt-2 flex snap-x snap-proximity gap-2 overflow-x-auto py-2 phone:mt-1 ${styles.catalogueCategories}`}
    >
      {categories.map(({ id, label, Icon }) => (
        <button
          key={id}
          className={[
            "catalogue-category flex min-h-control shrink-0 grow snap-start",
            "items-center justify-center gap-2",
            "rounded-button bg-surface",
            "px-3 text-meta font-bold whitespace-nowrap",
            "border border-border",
            pressable,
            "hover:bg-sage focus-visible:outline-offset-[-4px]",
            "aria-pressed:bg-primary-dark aria-pressed:text-white aria-pressed:[&_svg]:text-white",
            "aria-pressed:ring-1 aria-pressed:ring-primary aria-pressed:ring-inset",
            "[&_svg]:text-primary",
          ].join(" ")}
          aria-label={`${id === "all" ? "Все предложения" : label}: ${counts[id]}`}
          title={`${label}: ${counts[id]}`}
          aria-pressed={selected === id}
          onClick={() => onSelect(id)}
        >
          <Icon
            size={21}
            aria-hidden="true"
          />
          {label}
        </button>
      ))}
    </nav>
  );
}
