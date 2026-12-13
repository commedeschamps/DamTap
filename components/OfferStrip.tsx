import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import OfferCard from "./OfferCard";

type Props = { offers: Offer[]; referenceNow: number; favoriteIds: string[]; onFavorite: (id: string) => void };

export default function OfferStrip({ offers, referenceNow, favoriteIds, onFavorite }: Props) {
  return <section className="offer-section page-container" id="offers" aria-labelledby="offers-title">
    <div className="section-heading">
      <h2 id="offers-title">Вкусное рядом</h2>
      <Link className="text-link" href="/offers">Открыть каталог <ArrowRight size={18} aria-hidden="true" /></Link>
    </div>
    <p className="demo-note home-demo-note">{offers.length
      ? "Заведения, цены и остатки не проверены. Бронирование пока недоступно."
      : "Пока нет доступных предложений. Загляните позже."}</p>
    <div className="featured-grid">{offers.map(offer =>
      <OfferCard key={offer.id} offer={offer} referenceNow={referenceNow}
        favorite={favoriteIds.includes(offer.id)} onFavorite={() => onFavorite(offer.id)} />
    )}</div>
  </section>;
}
