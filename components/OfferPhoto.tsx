"use client";

import styles from "./OfferPhoto.module.css";
import { DiscountBadge, ImageCaption } from "./OfferLabels";
import OfferImage from "./OfferImage";
import { discountPercent } from "@/features/offers/model/price";
import Zoom from "react-medium-image-zoom";
import { X, ZoomIn } from "lucide-react";
import "react-medium-image-zoom/dist/styles.css";
import type { Offer } from "@/features/offers/model/offer";

export default function OfferPhoto({ offer }: { offer: Offer }) {
  const alt = offer.imageIsIllustration
    ? "Иллюстрация категории продуктов"
    : offer.title;
  const discount = discountPercent(offer.price, offer.oldPrice);
  return (
    <div className="detail-visual col-start-1 row-start-1 min-w-0 phone:row-auto">
      <Zoom
        a11yNameButtonZoom="Увеличить изображение"
        a11yNameButtonUnzoom="Закрыть увеличенное изображение"
        IconZoom={ZoomIn}
        IconUnzoom={X}
        zoomMargin={24}
        zoomImg={{ src: offer.image, alt }}
        classDialog="damtap-image-zoom"
      >
        <div
          className={[
            "detail-photo",
            styles.detailPhoto,
            "relative aspect-4/3 overflow-hidden",
            "rounded-card bg-surface-subtle",
            offer.imageIsIllustration ? "detail-photo-illustration" : "",
          ].join(" ")}
        >
          <OfferImage
            key={offer.image}
            path={offer.image}
            alt={alt}
            fill
            priority
            sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1200px) 50vw, 640px"
          />
          {discount > 0 && <DiscountBadge discount={discount} />}
          {offer.imageIsIllustration && (
            <ImageCaption>Иллюстрация категории</ImageCaption>
          )}
          {offer.imageIsGenerated && (
            <ImageCaption>ИИ-изображение</ImageCaption>
          )}
        </div>
      </Zoom>
      <p className="photo-zoom-hint mt-3.5 flex items-center justify-center gap-2 text-center text-caption text-muted-readable">
        <ZoomIn
          className="shrink-0"
          size={15}
          aria-hidden="true"
        />
        {offer.imageIsGenerated
          ? "Изображение создано ИИ. Нажмите, чтобы рассмотреть ближе."
          : "Нажмите на изображение, чтобы рассмотреть ближе"}
      </p>
    </div>
  );
}
