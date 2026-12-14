"use client";

import OfferImage from "./OfferImage";
import { discountPercent, formatPrice } from "@/features/offers/model/price";
import Link from "next/link";
import { ArrowUpRight, Clock3 } from "lucide-react";
import type { Offer } from "@/features/offers/model/offer";
import FavoriteButton from "./FavoriteButton";
import { pickupLabel } from "@/lib/pickup-time";
import { rememberOfferNavigation } from "@/lib/catalogue-scroll";

const portionPlural = new Intl.PluralRules("ru");
const portionWords: Record<string, string> = { one: "порция", few: "порции" };

export function portionLabel(quantity: number) {
  return `${quantity} ${portionWords[portionPlural.select(quantity)] ?? "порций"}`;
}

const distance = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

type Props = { offer: Offer; referenceNow: number; favorite: boolean; onFavorite: () => void; href?: string };
export default function OfferCard({ offer, referenceNow, favorite, onFavorite, href = `/offers/${offer.id}` }: Props) {
  const discount = discountPercent(offer.price, offer.oldPrice);
  const pickup = pickupLabel(offer.pickupStartsAt, offer.endsAt, referenceNow);
  const low = offer.quantityLeft <= 2;
  return <article className="offer-card" id={`offer-${offer.id}`}>
    <div className={`offer-image${offer.imageIsIllustration ? " offer-image-illustration" : ""}`}>
      <Link className="offer-image-link" href={href} onClick={event => rememberOfferNavigation(offer.id, event)} aria-label={`Подробнее: ${offer.title}`}><OfferImage key={offer.image} path={offer.image} alt={offer.imageIsIllustration ? "Иллюстрация категории продуктов" : offer.title} fill sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1199px) 40vw, 380px" /></Link>
      {discount > 0 && <span className="discount">−{discount}%</span>}
      <FavoriteButton className="offer-favorite" favorite={favorite} onToggle={onFavorite} label={`${favorite ? "Убрать из избранного" : "Добавить в избранное"}: ${offer.title}`} hint={favorite ? "Убрать из избранного" : "Сохранить на потом"} />
      {offer.imageIsIllustration && <span className="image-caption">Иллюстрация</span>}
    </div>
    <div className="offer-body">
      <h3><Link href={href} onClick={event => rememberOfferNavigation(offer.id, event)}>{offer.title}</Link></h3>
      <div className="card-price-row"><div className="prices"><strong>{formatPrice(offer.price)}</strong>{offer.oldPrice > offer.price && <del>{formatPrice(offer.oldPrice)}</del>}</div></div>
      <p className="venue">{offer.venue} · <span className="card-location">{offer.district}</span>
        {offer.userDistanceKm !== undefined && <span className="card-distance"> · {distance.format(offer.userDistanceKm)} км</span>}
      </p>
      <p className="card-pickup"><Clock3 size={16} aria-hidden="true" />{offer.quantityLeft > 0 ? pickup : "Порции закончились"}</p>
      <div className="offer-bottom">
        <span className="card-stock" data-low={low}>{low && offer.quantityLeft > 0 ? "Осталось " : ""}{portionLabel(offer.quantityLeft)}</span>
        <Link href={href} className="offer-open" aria-label={`Подробнее о предложении: ${offer.title}`} onClick={event => rememberOfferNavigation(offer.id, event)}>Подробнее<ArrowUpRight size={16} aria-hidden="true" /></Link></div>
    </div>
  </article>;
}
