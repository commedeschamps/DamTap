"use client";

import OfferImage from "./OfferImage";
import { discountPercent } from "@/features/offers/model/price";
import Zoom from "react-medium-image-zoom";
import { X, ZoomIn } from "lucide-react";
import "react-medium-image-zoom/dist/styles.css";
import type { Offer } from "@/features/offers/model/offer";

export default function OfferPhoto({ offer }: { offer: Offer }) {
  const alt = offer.imageIsIllustration ? "Иллюстрация категории продуктов" : offer.title;
  const discount = discountPercent(offer.price, offer.oldPrice);
  return <div className="detail-visual">
    <Zoom a11yNameButtonZoom="Увеличить изображение" a11yNameButtonUnzoom="Закрыть увеличенное изображение" IconZoom={ZoomIn} IconUnzoom={X} zoomMargin={24} zoomImg={{ src: offer.image, alt }} classDialog="damtap-image-zoom">
      <div className={`detail-photo${offer.imageIsIllustration ? " detail-photo-illustration" : ""}`}>
        <OfferImage key={offer.image} path={offer.image} alt={alt} fill priority sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1200px) 50vw, 640px" />
        {discount > 0 && <span className="discount">−{discount}%</span>}
        {offer.imageIsIllustration && <span className="image-caption">Иллюстрация категории</span>}
        {offer.imageIsGenerated && <span className="image-caption">ИИ-изображение</span>}
      </div>
    </Zoom>
    <p className="photo-zoom-hint"><ZoomIn size={15} aria-hidden="true" />{offer.imageIsGenerated ? "Изображение создано ИИ. Нажмите, чтобы рассмотреть ближе." : "Нажмите на изображение, чтобы рассмотреть ближе"}</p>
  </div>;
}
