"use client";

import { buttonClass } from "@/components/ui/actions";
import { useRef } from "react";
import Link from "next/link";
import DeferredScene from "./DeferredScene";
import Image, { type StaticImageData } from "next/image";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import discover from "@/public/images/journey-discover.webp";
import details from "@/public/images/journey-details.webp";
import enjoy from "@/public/images/journey-enjoy.webp";
import useCarousel from "./useCarousel";
import s from "./Journey.module.css";

type Step = {
  image: StaticImageData;
  title: string;
  text: string;
  alt: string;
  action: string;
};
const bookingEnabled = process.env.NEXT_PUBLIC_AUTH_ENABLED === "true";
const steps: Step[] = [
  {
    image: discover,
    title: "Найдите блюдо",
    action: "Смотреть предложения",
    text: "Найдите блюдо или заведение. Подберите категорию, район и удобную цену.",
    alt: "На набережной Астаны парень в зелёном худи выбирает между круассаном, салатом и десертом.",
  },
  {
    image: details,
    title: "Бронирование",
    action: "Посмотреть предложения",
    text: bookingEnabled
      ? "Откройте карточку, выберите количество порций и подтвердите бронь."
      : "Откройте карточку, чтобы проверить цену, остаток и время самовывоза.",
    alt: "В кафе парень сверяет адрес и время получения на экране телефона.",
  },
  {
    image: enjoy,
    title: "Заберите еду",
    action: "Найти вкусное",
    text: bookingEnabled
      ? "Заберите заказ по адресу и в часы выдачи из карточки."
      : "В карточке указаны адрес и условия самовывоза.",
    alt: "Парень наслаждается сэндвичем в парке у реки.",
  },
];

function StepImage({ step }: { step: Step }) {
  return (
    <div className={s.art}>
      <DeferredScene className={s.scene}>
        <Image
          src={step.image}
          alt={step.alt}
          fill
          placeholder="blur"
          sizes="(min-width: 1200px) 420px, (max-width: 880px) 100vw, 670px"
        />
        {step.image !== details && (
          <Image
            className={step.image === enjoy ? s.enjoy : s.discover}
            src="/brand/damtap-symbol-192.png"
            width={64}
            height={64}
            alt=""
          />
        )}
      </DeferredScene>
    </div>
  );
}
export default function HowItWorks() {
  const carousel = useCarousel(steps.length, 8000, true);
  const { index, select, paused, reduced } = carousel;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <section
      id="how-it-works"
      className={`py-(--section-space) ${s.journey}`}
      aria-labelledby="how-title"
      {...carousel.interactions}
      onKeyDown={(event) => {
        if (event.altKey || event.metaKey || event.ctrlKey) return;
        const target: Partial<Record<string, number>> = {
          ArrowLeft: index - 1,
          ArrowRight: index + 1,
          Home: 0,
          End: steps.length - 1,
        };
        const position = target[event.key];
        if (typeof position !== "number") return;
        event.preventDefault();
        const next = (position + steps.length) % steps.length;
        select(next);
        buttons.current[next]?.focus({ preventScroll: true });
      }}
    >
      <div className={`page-container laptop:grid ${s.layout}`}>
        <div className={s.intro}>
          <h2
            id="how-title"
            tabIndex={-1}
          >
            Как работает DamTap?
          </h2>
          <p className="hidden laptop:block">
            Находите вкусные блюда со скидкой рядом с вами за несколько простых
            шагов.
          </p>
        </div>
        <ol className="mt-8 grid grid-cols-3 gap-(--content-gap) laptop:hidden">
          {steps.map((step, i) => (
            <li
              key={step.title}
              className="min-w-0"
            >
              <StepImage step={step} />
              <h3 className="mt-4 flex items-center gap-3 text-card font-extrabold">
                <span className="grid size-8 place-items-center rounded-pill bg-primary text-body text-white">
                  {i + 1}
                </span>
                {step.title}
              </h3>
              <p className="mt-2 text-label text-muted-readable">{step.text}</p>
            </li>
          ))}
        </ol>
        <div
          className="hidden min-w-0 laptop:block"
          role="group"
          aria-label="Шаги"
          aria-roledescription="Карусель"
        >
          <div
            className={`mx-2 mb-5 flex items-center justify-between ${s.steps}`}
          >
            {steps.map(({ title }, i) => (
              <button
                key={title}
                ref={(node) => {
                  buttons.current[i] = node;
                }}
                onClick={() => select(i)}
                aria-current={index === i ? "step" : undefined}
                aria-label={`Шаг ${i + 1}. ${title}`}
              >
                <b>{i + 1}</b>
                <span>{title}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <div
              className={`relative grid overflow-hidden rounded-business border-2 border-white bg-home shadow-card-hover ${s.card}`}
              {...carousel.swipe}
              data-direction={carousel.direction}
            >
              {steps.map((step, i) => (
                <article
                  className={s.slide}
                  key={step.title}
                  inert={index !== i}
                  aria-hidden={index !== i}
                >
                  <div className={s.copy}>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                    <Link
                      href="/offers"
                      className={buttonClass("primary", s.cta)}
                    >
                      {step.action} <ArrowRight size={17} />
                    </Link>
                  </div>
                  <StepImage step={step} />
                </article>
              ))}
              <div className={s.dots}>
                {steps.map(({ title }, i) => (
                  <button
                    key={title}
                    aria-label={`Перейти к шагу ${i + 1}`}
                    aria-current={i === index || undefined}
                    onClick={() => select(i)}
                  >
                    <span />
                  </button>
                ))}
                {!reduced && (
                  <button
                    onClick={carousel.toggle}
                    aria-label={
                      paused
                        ? "Продолжить показ шагов"
                        : "Приостановить показ шагов"
                    }
                  >
                    {paused ? <Play size={16} /> : <Pause size={16} />}
                  </button>
                )}
              </div>
            </div>
            <button
              className={s.prev}
              aria-label="Предыдущий шаг"
              onClick={() => select(index - 1)}
            >
              <ArrowLeft size={20} />
            </button>
            <button
              className={s.next}
              aria-label="Следующий шаг"
              onClick={() => select(index + 1)}
            >
              <ArrowRight size={20} />
            </button>
            <span
              className="sr-only"
              aria-live={carousel.playing ? "off" : "polite"}
            >
              {steps[index].title}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
