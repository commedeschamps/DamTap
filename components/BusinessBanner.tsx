"use client";

import { buttonClass } from "@/components/ui/actions";
import Image from "next/image";
import panorama from "@/public/images/business-closing-time.webp";
import {
  ArrowRight,
  ChartNoAxesCombined,
  Leaf,
  UsersRound,
} from "lucide-react";
import s from "./BusinessBanner.module.css";

const benefits = [
  { Icon: ChartNoAxesCombined, label: "Дополни\u00adтельная выручка" },
  { Icon: Leaf, label: "Меньше пищевых отходов" },
  { Icon: UsersRound, label: "Новые покупатели" },
];

function Frame() {
  return (
    <svg
      aria-hidden="true"
      className={s.frame}
    >
      <rect
        x="0.5"
        y="0.5"
        fill="none"
        stroke="currentColor"
      />
    </svg>
  );
}

function Decorations() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
    >
      <svg
        viewBox="0 0 440 104"
        className="absolute bottom-0 left-0 w-[30%] text-primary max-md:hidden"
      >
        <path
          fill="currentColor"
          opacity=".6"
          d="M0 4Q140 12 240 104H0Z"
        />
        <path
          fill="none"
          stroke="currentColor"
          d="M0 95Q260 16 438 104"
        />
      </svg>
      <div className={s.outer}>
        <Frame />
        {[
          "top-0 left-0",
          "top-0 right-0",
          "bottom-0 left-0",
          "bottom-0 right-0",
        ].map((position) => (
          <svg
            key={position}
            viewBox="0 0 20 20"
            className={`absolute size-4 fill-cream max-md:size-3 ${position}`}
          >
            <path d="M10 0C11 7 13 9 20 10C13 11 11 13 10 20C9 13 7 11 0 10C7 9 9 7 10 0Z" />
          </svg>
        ))}
        <div className={s.signature}>
          <Image
            src="/brand/damtap-symbol-64.png"
            width={16}
            height={16}
            alt=""
          />
        </div>
      </div>
    </div>
  );
}

export default function BusinessBanner({
  onPartner,
}: {
  onPartner: () => void;
}) {
  return (
    <section
      className={`relative isolate bg-primary-dark text-white ${s.section}`}
      id="business"
      aria-labelledby="business-title"
    >
      <Decorations />
      <div className={`relative isolate page-container ${s.banner}`}>
        <Frame />
        <div
          className={[
            "px-4 pt-7 min-[971px]:w-[45%] min-[971px]:py-5 min-[971px]:pr-0",
            "min-[971px]:pl-[3%] min-[1201px]:py-[2.8%] min-[1201px]:pl-[4%]",
            "md:max-[971px]:px-8 md:max-[971px]:pt-8",
          ].join(" ")}
        >
          <strong className="mb-3 block text-label text-green-soft">
            DamTap для заведений
          </strong>
          <h2
            id="business-title"
            className={s.title}
          >
            Закрывайте смену,{" "}
            <span className="block text-green-soft">а не возможности.</span>
          </h2>
          <p className="max-w-[42ch] pt-4 pb-5 text-pretty max-[1201px]:py-3 max-[1201px]:text-label">
            Предлагайте непроданные блюда новым покупателям вместо того, чтобы
            списывать их.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 xl:gap-x-5">
            <button
              className={buttonClass("custom", s.connect)}
              onClick={onPartner}
            >
              Условия подключения <ArrowRight size={17} />
            </button>
            <a
              className={s.link}
              href="#how-it-works"
            >
              Как это работает
            </a>
          </div>
          <small className="mt-2 block text-meta">
            Приём заявок пока закрыт.
          </small>
          <ul
            className={[
              "mt-6 grid grid-cols-3 text-center text-meta leading-(--leading-ui)",
              "font-semibold max-[1201px]:text-caption",
              "max-md:-mx-2 xl:mt-8",
            ].join(" ")}
          >
            {benefits.map(({ Icon, label }) => (
              <li
                key={label}
                className="flex flex-col items-center gap-2 px-1 text-balance wrap-anywhere first:text-pretty"
              >
                <Icon
                  size={28}
                  strokeWidth={1.8}
                  className="text-cream max-md:size-6"
                  aria-hidden="true"
                />
                <span className="max-w-[16ch]">{label}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={s.art}>
          <div className={s.scene}>
            <Image
              src={panorama}
              fill
              sizes="(max-width: 970px) 100vw, (max-width: 1360px) 66vw, 845px"
              alt="Перед закрытием владелец пекарни в Астане размещает предложения в DamTap на планшете. На прилавке остались круассаны и тарталетки, рядом собраны заказы."
            />
            <Image
              className={s.mark}
              src="/brand/damtap-symbol-192.png"
              width={80}
              height={80}
              alt=""
            />
          </div>
        </div>
      </div>
    </section>
  );
}
