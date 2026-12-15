"use client";

import { forwardRef } from "react";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import type { Offer } from "@/features/offers/model/offer";
import { layoutTransition } from "@/lib/motion";
import OfferCard from "./OfferCard";

type Props = {
  offer: Offer;
  referenceNow: number;
  favorite: boolean;
  onFavorite: () => void;
  href: string;
};
const CatalogueCard = forwardRef<HTMLDivElement, Props>(
  function CatalogueCard(props, ref) {
    const present = useIsPresent();
    const reducedMotion = useReducedMotion();
    return (
      <motion.div
        ref={ref}
        className="catalogue-card-wrap row-span-6 mb-4 grid min-w-0 grid-rows-subgrid"
        layout={reducedMotion ? false : "position"}
        initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{
          opacity: 0,
          y: reducedMotion ? 0 : 4,
          transition: { duration: reducedMotion ? 0 : 0.12 },
        }}
        transition={reducedMotion ? { duration: 0 } : layoutTransition}
        inert={!present}
      >
        <OfferCard
          catalogue
          {...props}
        />
      </motion.div>
    );
  },
);

export default CatalogueCard;
