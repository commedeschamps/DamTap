import type { Offer } from "@/features/offers/model/offer";
import OfferCard from "./OfferCard";

type Props = {
  offer: Offer;
  referenceNow: number;
  favorite: boolean;
  onFavorite: () => void;
  href: string;
};

export default function CatalogueCard(props: Props) {
  return (
    <div className="catalogue-card-wrap row-span-6 mb-4 grid min-w-0 grid-rows-subgrid">
      <OfferCard
        catalogue
        {...props}
      />
    </div>
  );
}
