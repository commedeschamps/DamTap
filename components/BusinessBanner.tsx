import Image from "next/image";
import {
  ArrowRight,
  ChartNoAxesCombined,
  Leaf,
  UsersRound,
} from "lucide-react";

import { buttonClass } from "@/components/ui/actions";
import panorama from "@/public/images/business-closing-time.webp";
import BusinessDialog from "./BusinessDialog";
import DeferredScene from "./DeferredScene";
import styles from "./BusinessBanner.module.css";

const benefits = [
  { Icon: UsersRound, label: "Новые покупатели" },
  { Icon: ChartNoAxesCombined, label: "Дополнительная выручка" },
  { Icon: Leaf, label: "Меньше пищевых отходов" },
];

export default function BusinessBanner() {
  return (
    <section
      id="business"
      aria-labelledby="business-title"
      className="page-container overflow-hidden rounded-hero bg-primary-dark text-white"
    >
      <div className={styles.banner}>
        <div className={styles.copy}>
          <p className="mb-3 text-label font-extrabold text-green-soft">
            DamTap для заведений
          </p>
          <h2
            id="business-title"
            className={styles.title}
          >
            Закрывайте смену,{" "}
            <span className="block text-green-soft">а не возможности.</span>
          </h2>
          <p className="mt-3 max-w-[42ch] text-label leading-(--leading-meta) text-pretty">
            Предлагайте непроданные блюда новым покупателям вместо того, чтобы
            списывать их.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <BusinessDialog>
              <button
                type="button"
                className={buttonClass("custom", styles.connect)}
              >
                Условия подключения
                <ArrowRight
                  aria-hidden="true"
                  size={17}
                />
              </button>
            </BusinessDialog>
            <a
              className="inline-flex min-h-control items-center text-label font-semibold underline underline-offset-4 hover:text-green-soft"
              href="#how-it-works"
            >
              Как это работает
            </a>
          </div>
          <p className="mt-2 text-meta text-green-soft">
            Подайте заявку — подключение бесплатно.
          </p>

          <ul
            role="list"
            className={[
              "mt-5 flex list-none flex-wrap gap-x-4 gap-y-2",
              "text-meta leading-(--leading-ui) font-semibold",
              "lg:grid lg:grid-cols-3 lg:gap-x-3",
            ].join(" ")}
          >
            {benefits.map(({ Icon, label }) => (
              <li
                key={label}
                className="flex min-w-0 items-center gap-2 lg:flex-col lg:text-center"
              >
                <Icon
                  aria-hidden="true"
                  className="size-5 shrink-0 text-green-soft lg:size-6"
                  strokeWidth={1.8}
                />
                <span className="text-balance">{label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className={styles.art}>
          <DeferredScene className={styles.scene}>
            <Image
              src={panorama}
              fill
              loading="eager"
              sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1199px) 710px, 820px"
              alt="Перед закрытием владелец пекарни в Астане размещает предложения в DamTap на планшете. На прилавке остались круассаны и тарталетки, рядом собраны заказы."
            />
            <Image
              className={styles.mark}
              src="/brand/damtap-symbol-192.png"
              width={80}
              height={80}
              alt=""
            />
          </DeferredScene>
        </div>
      </div>
    </section>
  );
}
