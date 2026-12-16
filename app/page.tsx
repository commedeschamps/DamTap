import { Suspense } from "react";
import BusinessBanner from "@/components/BusinessBanner";
import Hero from "@/components/Hero";
import HeroSearch from "@/components/HeroSearch";
import HomeExperience, {
  HomeCollection,
  HomeFeatured,
} from "@/components/HomeExperience";
import HowItWorks from "@/components/HowItWorks";
import { loadHomeCatalogue } from "@/features/offers/api/home";
import { getHomePage } from "@/features/offers/api/server";
import styles from "@/components/Hero.module.css";

export const dynamic = "force-dynamic";

function FeaturedLoading() {
  return (
    <div
      className={styles.carousel}
      role="status"
    >
      <span
        id="loading-title"
        className="sr-only"
      >
        Загружаем предложения
      </span>
      <div
        className={styles.viewport}
        aria-hidden="true"
      >
        <div className={styles.card}>
          <div className={styles.photo} />
          <div className={styles.details}>
            <div className="h-5 rounded-small bg-border" />
            <div className="mt-2 h-4 w-2/3 rounded-small bg-border" />
          </div>
          <div className={styles.facts}>
            <div className="h-10 w-2/3 rounded-small bg-green-soft" />
          </div>
          <div className={`${styles.timer} min-h-9`} />
          <div className="min-h-control rounded-button bg-green-soft phone:col-span-full" />
        </div>
      </div>
      <div
        className={`${styles.controls} h-11`}
        aria-hidden="true"
      />
    </div>
  );
}

function CollectionLoading() {
  return (
    <div
      aria-hidden="true"
      className="page-container mt-4"
    >
      <div className="grid grid-cols-4 gap-4 phone:grid-cols-2 phone:gap-2">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-22 rounded-card bg-white phone:h-16 narrow:h-26"
          />
        ))}
      </div>
      <div className="mt-10 mb-4 grid gap-2 phone:mt-4">
        <div className="h-8 w-48 rounded-small bg-border" />
        <div className="h-5 w-2/3 rounded-small bg-border" />
      </div>
      <div
        className={[
          "grid grid-cols-3 gap-(--content-gap)",
          "compact:grid-cols-2 compact:gap-4 phone:grid-cols-1",
        ].join(" ")}
      >
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="overflow-hidden rounded-card bg-white tablet:last:hidden"
          >
            <div className="aspect-[8/5] bg-green-soft" />
            <div className="grid min-h-56 content-start gap-4 p-4">
              <div className="h-5 rounded-small bg-border" />
              <div className="h-7 w-1/3 rounded-small bg-border" />
              <div className="h-4 w-2/3 rounded-small bg-border" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const initialPage = loadHomeCatalogue(getHomePage).catch(() => null);
  return (
    <main id="main">
      <HomeExperience initialPage={initialPage}>
        <Hero>
          <Suspense fallback={<FeaturedLoading />}>
            <HomeFeatured />
          </Suspense>
        </Hero>
        <HeroSearch />
        <Suspense fallback={<CollectionLoading />}>
          <HomeCollection />
        </Suspense>
      </HomeExperience>
      <HowItWorks />
      <BusinessBanner />
    </main>
  );
}
