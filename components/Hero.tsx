import Image from "next/image";
import Link from "next/link";
import { Navigation } from "lucide-react";
import artwork from "@/public/images/hero-astana.webp";
import Logo from "./Logo";
import FeaturedOffers, { type FeaturedProps } from "./FeaturedOffers";
import styles from "./Hero.module.css";

export default function Hero(props: FeaturedProps) {
  return (
    <section
      className={[
        "hero relative isolate page-container mt-5 grid overflow-hidden",
        "rounded-hero bg-cream text-text",
        "phone:mt-3 phone:rounded-section",
        styles.hero,
      ].join(" ")}
      aria-labelledby="hero-title"
    >
      <div
        className={`pointer-events-none absolute inset-0 -z-1 ${styles.scene}`}
      >
        <Image
          src={artwork}
          alt="Парень с пакетом еды на фоне Байтерека в Астане"
          priority
          fill
          sizes="(max-width: 767px) 180vw, (max-width: 1360px) 100vw, 1280px"
        />
        <Image
          className={styles.stamp}
          src="/brand/damtap-symbol-192.png"
          alt=""
          width={192}
          height={192}
        />
      </div>

      <div className={styles.copy}>
        <Logo className={styles.logo} />
        <h1 id="hero-title">
          Хорошая еда <br />
          не должна <br />
          <span>пропадать</span>
        </h1>
        <p>
          Покупай качественные блюда <br />
          из кафе и ресторанов рядом <br />
          со скидкой до 70%
        </p>
        <div className={`flex ${styles.actions}`}>
          <Link href="/offers?nearby=true#catalogue-results-title">
            <Navigation
              size={17}
              aria-hidden="true"
            />
            Блюда рядом со мной
          </Link>
          <a href="#how-it-works">Как это работает?</a>
        </div>
      </div>

      <FeaturedOffers {...props} />
    </section>
  );
}
