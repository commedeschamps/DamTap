import { textLink } from "@/components/ui/actions";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import OfferCard from "./OfferCard";

type Props = {
  offers: Offer[];
  referenceNow: number;
  favoriteIds: string[];
  onFavorite: (id: string) => void;
};

export default function OfferStrip({
  offers,
  referenceNow,
  favoriteIds,
  onFavorite,
}: Props) {
  return (
    <section
      className="offer-section page-container mt-10 phone:mt-4"
      id="offers"
      aria-labelledby="offers-title"
    >
      <div className="section-heading mb-1 flex items-center justify-between gap-6 phone:flex-wrap phone:gap-x-2 phone:gap-y-0">
        <h2
          className="min-w-0 phone:text-mobile-section"
          id="offers-title"
        >
          Вкусное рядом
        </h2>
        <Link
          className={`${textLink} phone:ml-auto phone:shrink-0`}
          href="/offers"
        >
          {"Открыть каталог "}
          <ArrowRight
            size={18}
            aria-hidden="true"
          />
        </Link>
      </div>
      <p className="demo-note home-demo-note mb-3 text-label leading-(--leading-meta) text-muted-readable">
        {offers.length
          ? "Заведения, цены и остатки не проверены. Бронирование пока недоступно."
          : "Пока нет доступных предложений. Загляните позже."}
      </p>
      <div className="featured-grid grid grid-cols-3 gap-(--content-gap) compact:grid-cols-2 compact:gap-4 phone:grid-cols-1 tablet:[&>article:nth-child(3)]:hidden">
        {offers.map((offer) => (
          <OfferCard
            key={offer.id}
            offer={offer}
            referenceNow={referenceNow}
            favorite={favoriteIds.includes(offer.id)}
            onFavorite={() => onFavorite(offer.id)}
          />
        ))}
      </div>
    </section>
  );
}
