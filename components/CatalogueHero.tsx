import Image from "next/image";
import { MapPin } from "lucide-react";
import type { ReactNode } from "react";
import artwork from "@/public/images/catalogue-pickup.webp";
import styles from "./Catalogue.module.css";

export default function CatalogueHero({
  favorites,
  children,
}: {
  favorites: boolean;
  children: ReactNode;
}) {
  return (
    <header
      className={[
        "catalogue-heading relative isolate overflow-hidden",
        "rounded-section bg-green-soft",
        "px-10 py-4 laptop:px-6",
        "phone:px-4 phone:py-3",
        styles.hero,
      ].join(" ")}
    >
      <div className="relative z-1 w-[66%] phone:w-full">
        <span className="inline-flex items-center gap-1.5 rounded-pill bg-surface px-3 py-0.5 text-meta font-bold text-primary-dark">
          <MapPin
            size={16}
            aria-hidden="true"
          />
          Астана
        </span>
        <h1
          className={[
            "mt-1 text-(length:--type-section)",
            "leading-tight font-extrabold tracking-tight",
            "phone:text-price small-phone:max-w-[65%]",
            "small-phone:text-[clamp(var(--type-card),5.25vw,var(--type-title))]",
          ].join(" ")}
        >
          {favorites ? (
            "Ваше избранное"
          ) : (
            <>
              <span className="small-phone:block small-phone:whitespace-nowrap">
                Найди что-нибудь
              </span>{" "}
              вкусное.
            </>
          )}
        </h1>
        <p
          className={[
            "mt-1 mb-3 text-body leading-snug font-medium text-muted-readable",
            "min-[541px]:max-[767px]:max-w-[73%]",
            "compact:text-label phone:mt-1 phone:mb-2 phone:text-meta",
          ].join(" ")}
        >
          {favorites
            ? "Сохранённые блюда, к которым хочется вернуться."
            : "Выгодные предложения заведений Астаны по приятной цене."}
        </p>
        {children}
      </div>
      <div
        aria-hidden="true"
        className={[
          "pointer-events-none absolute right-[1%] bottom-0 aspect-2/1",
          "max-h-full w-[34%] max-w-[400px]",
          "phone:top-1 phone:bottom-auto phone:w-[25%] phone:max-w-[166px]",
          "small-phone:top-2 small-phone:w-[35%] small-phone:max-w-[144px]",
        ].join(" ")}
      >
        <Image
          src={artwork}
          alt=""
          priority
          sizes="(max-width: 1200px) 36vw, 400px"
          className="size-full"
        />
        <Image
          src="/brand/damtap-symbol-192.png"
          alt=""
          width={192}
          height={192}
          className="absolute top-[40%] left-[42%] w-[12%]"
        />
      </div>
    </header>
  );
}
