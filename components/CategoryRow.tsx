"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Offer, OfferCategory } from "@/features/offers/model/offer";
import { categoryCounts } from "@/lib/catalogue";
import { offerImageProps } from "@/lib/offer-images";

const countPlural = new Intl.PluralRules("ru");
const countWords = { one: "предложение", few: "предложения", many: "предложений", other: "предложения", zero: "предложений", two: "предложения" };

export { catalogueCategories as categories } from "@/lib/catalogue";

export default function CategoryRow({ offers, counts, selected, onSelect }: { offers: Offer[]; counts?: Record<string, number>; selected: OfferCategory | "all"; onSelect: (id: OfferCategory | "all") => void }) {
  const rail = useRef<HTMLElement>(null);
  const [navigation, setNavigation] = useState({ previous: false, next: false });
  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    const sync = () => setNavigation({ previous: element.scrollLeft > 1, next: element.scrollLeft + element.clientWidth < element.scrollWidth - 1 });
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    element.addEventListener("scroll", sync, { passive: true });
    sync();
    return () => { observer.disconnect(); element.removeEventListener("scroll", sync); };
  }, [offers.length]);
  function scroll(direction: number) {
    const element = rail.current;
    if (element) element.scrollBy({ left: direction * element.clientWidth * .8, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  const categories = categoryCounts(offers).map(item => ({ ...item, count: counts ? counts[item.id] ?? 0 : item.count }));
  const featured = categories.filter((category): category is typeof category & { image: string } => !!category.image);
  const unavailable = categories.filter(category => !category.image && category.count === 0);
  return <section className="category-discovery page-container" aria-labelledby="category-title">
    <div className="category-heading"><h2 id="category-title">Что вам по вкусу?</h2><div className="category-heading-actions"><button className="text-link" onClick={() => onSelect("all")}>Смотреть все <ArrowRight size={16} aria-hidden="true" /></button><div className="category-controls"><button className="category-scroll" disabled={!navigation.previous} onClick={() => scroll(-1)} aria-label="Предыдущие категории"><ArrowLeft size={18} aria-hidden="true" /></button><button className="category-scroll" disabled={!navigation.next} onClick={() => scroll(1)} aria-label="Следующие категории"><ArrowRight size={18} aria-hidden="true" /></button></div></div></div>
    <nav ref={rail} className="categories" aria-label="Категории продуктов">
      {featured.map(({ id, label, count, image }) => <button key={id} className="category" disabled={count === 0} aria-pressed={selected === id} onClick={() => onSelect(selected === id ? "all" : id)}>
        <span className="category-photo"><Image {...offerImageProps(image)} alt="" fill sizes="(max-width: 767px) 120px, (max-width: 1023px) 132px, 144px" /></span>
        <span className="category-copy"><strong>{label}</strong><small>{count > 0 ? `${count} ${countWords[countPlural.select(count)]}` : "Пока нет предложений"}</small></span>
      </button>)}
    </nav>
    {unavailable.length > 0 && <details className="category-unavailable"><summary>Другие категории <ChevronDown size={15} aria-hidden="true" /></summary><p>Пока без предложений: {unavailable.map(category => category.label.toLocaleLowerCase("ru")).join(", ")}.</p></details>}
  </section>;
}
