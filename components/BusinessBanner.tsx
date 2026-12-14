"use client";

import Image from "next/image";
import panorama from "@/public/images/business-evening-astana.webp";
import { ArrowRight, ChartNoAxesCombined, Leaf, UsersRound } from "lucide-react";
import s from "./BusinessBanner.module.css";

const benefits = [
  { Icon: ChartNoAxesCombined, label: "Дополнительная выручка" },
  { Icon: Leaf, label: "Меньше пищевых отходов" },
  { Icon: UsersRound, label: "Новые покупатели" },
];

export default function BusinessBanner({ onPartner }: { onPartner: () => void }) {
  return <section className={`page-container ${s.banner}`} id="business" aria-labelledby="business-title">
    <div className={s.content}>
      <strong>DamTap для заведений</strong>
      <h2 id="business-title">Ваш день заканчивается. <span>Возможности остаются</span></h2>
      <p>Предлагайте непроданные блюда новым покупателям вместо того, чтобы списывать их.</p>
      <div className={s.actions}>
        <button className={`button ${s.connect}`} onClick={onPartner}>Условия подключения <ArrowRight size={17} /></button>
        <a href="#how-it-works">Как это работает</a>
      </div>
      <small>Приём заявок пока закрыт.</small>
      <ul>{benefits.map(({ Icon, label }) => <li key={label}><Icon size={26} aria-hidden="true" />{label}</li>)}</ul>
    </div>
    <div className={s.art}>
      <div className={s.scene}>
        <Image src={panorama} fill placeholder="blur" sizes="(max-width: 800px) 150vw, (max-width: 1360px) 100vw, 1280px"
          alt="На фоне вечерней Астаны пекарь в тюбетейке передаёт покупателю пакет свежих круассанов." />
        <Image className={s.mark} src="/brand/damtap-symbol-192.png" width={80} height={80} alt="" />
      </div>
    </div>
  </section>;
}
