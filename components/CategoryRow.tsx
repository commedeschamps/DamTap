"use client";

import Image from "next/image";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { Offer, OfferCategory } from "@/data/offers";
import { categoryCounts } from "@/lib/catalogue";
import { offerImageProps } from "@/lib/offer-images";

const countPlural = new Intl.PluralRules("ru");
const countWords = { one: "предложение", few: "предложения", many: "предложений", other: "предложения", zero: "предложений", two: "предложения" };

export { catalogueCategories as categories } from "@/lib/catalogue";

export default function CategoryRow({ offers, selected, onSelect }: { offers: Offer[]; selected: OfferCategory | "all"; onSelect: (id: OfferCategory | "all") => void }) {
  const categories = categoryCounts(offers);
  const featured = categories.filter((category): category is typeof category & { image: string } => !!category.image);
  const unavailable = categories.filter(category => !category.image && category.count === 0);
  return <section className="category-discovery page-container" aria-labelledby="category-title">
    <div className="category-heading"><h2 id="category-title">Что вам по вкусу?</h2><button className="text-link" onClick={() => onSelect("all")}>Смотреть все <ArrowRight size={16} aria-hidden="true" /></button></div>
    <nav className="categories" aria-label="Категории продуктов">
      {featured.map(({ id, label, count, image }) => <button key={id} className="category" disabled={count === 0} aria-pressed={selected === id} onClick={() => onSelect(selected === id ? "all" : id)}>
        <span className="category-photo"><Image {...offerImageProps(image)} alt="" fill sizes="(max-width: 767px) 120px, (max-width: 1023px) 148px, (max-width: 1247px) 16vw, 184px" /></span>
        <span className="category-copy"><strong>{label}</strong><small>{count > 0 ? `${count} ${countWords[countPlural.select(count)]}` : "Пока нет предложений"}</small></span>
      </button>)}
    </nav>
    {unavailable.length > 0 && <details className="category-unavailable"><summary>Другие категории <ChevronDown size={15} aria-hidden="true" /></summary><p>Пока без предложений: {unavailable.map(category => category.label.toLocaleLowerCase("ru")).join(", ")}.</p></details>}
  </section>;
}
