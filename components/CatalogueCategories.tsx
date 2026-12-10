"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ChevronDown, LayoutGrid } from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import { categoryCounts } from "@/lib/catalogue";
import { offerImageProps } from "@/lib/offer-images";

export default function CatalogueCategories({ offers, counts, selected, onSelect }: { offers: Offer[]; counts?: Record<string, number>; selected: string; onSelect: (category: string) => void }) {
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = rail.current;
    const active = element?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!element || !active) return;
    const bounds = element.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      element.scrollTo({ left: element.scrollLeft + item.left - bounds.left - (element.clientWidth - item.width) / 2, behavior: "instant" });
    }
  }, [selected]);
  const categories = categoryCounts(offers).map(item => ({ ...item, count: counts ? counts[item.id] ?? 0 : item.count }));
  const total = counts?.all ?? offers.length;
  const available = categories.filter(category => category.count > 0 || category.id === selected);
  const unavailable = categories.filter(category => category.count === 0 && category.id !== selected);
  return <div className="catalogue-category-section">
    <nav ref={rail} className="catalogue-categories" aria-label="Категории предложений">
      <button className="catalogue-category" aria-label={`Все предложения: ${total}`} aria-pressed={selected === "all"} onClick={() => onSelect("all")}><LayoutGrid size={20} aria-hidden="true" /><span>Все<small>{total}</small></span></button>
      {available.map(category => <button key={category.id} className="catalogue-category" aria-pressed={selected === category.id} onClick={() => onSelect(category.id)}>{category.image ? <Image {...offerImageProps(category.image)} width={44} height={44} sizes="44px" alt="" /> : <LayoutGrid size={20} aria-hidden="true" />}<span>{category.label}<small>{category.count}</small></span></button>)}
      {unavailable.length > 0 && <Popover.Root><Popover.Trigger className="catalogue-category catalogue-category-more" aria-label="Другие категории">Ещё<ChevronDown size={16} aria-hidden="true" /></Popover.Trigger><Popover.Portal><Popover.Content className="category-popover" sideOffset={8} collisionPadding={16} align="end"><p>Нет подходящих предложений</p><ul>{unavailable.map(category => <li key={category.id}>{category.label}</li>)}</ul></Popover.Content></Popover.Portal></Popover.Root>}
    </nav>
  </div>;
}
