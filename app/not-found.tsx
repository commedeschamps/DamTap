import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { House, ShoppingBasket } from "lucide-react";
import illustration from "@/public/images/mascot-not-found.webp";
import styles from "./not-found.module.css";

export const metadata: Metadata = { title: "Страница не найдена — DamTap" };

export default function NotFound() {
  return (
    <main id="main" className={`page-container ${styles.panel}`} aria-labelledby="not-found-title">
      <div className={styles.scene}>
        <Image
          src={illustration}
          alt="Парень в зелёном худи рассматривает через лупу пакет DamTap на фоне Байтерека"
          sizes="(max-width: 767px) 100vw, (max-width: 1360px) 65vw, 820px"
          priority
        />
        <Image className={styles.mark} src="/brand/damtap-symbol-192.png" width={192} height={192} alt="" />
      </div>
      <div className={styles.message}>
        <p className={styles.code}>404</p>
        <h1 id="not-found-title">Страница не найдена</h1>
        <p className={styles.description}>
          Похоже, мы свернули не туда.<br />
          Но вкусные предложения всё ещё ждут вас.
        </p>
        <div className={styles.actions}>
          <Link className="button button-primary" href="/offers"><ShoppingBasket size={21} aria-hidden="true" />В каталог</Link>
          <Link className="button button-outline" href="/"><House size={21} aria-hidden="true" />На главную</Link>
        </div>
      </div>
    </main>
  );
}
