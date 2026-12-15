"use client";

import { buttonClass } from "@/components/ui/actions";
import { useRef } from "react";
import Link from "next/link";
import Image, { type StaticImageData } from "next/image";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { motion } from "motion/react";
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
const steps: Step[] = [
  {
    image: discover,
    title: "Выберите по вкусу",
    action: "Смотреть предложения",
    text: "Найдите блюдо или заведение. Подберите категорию, район и удобную цену.",
    alt: "На набережной Астаны парень в зелёном худи выбирает между круассаном, салатом и десертом.",
  },
  {
    image: details,
    title: "Проверьте детали",
    action: "Посмотреть предложения",
    text: "Уточните стоимость, состав блюда, адрес заведения и время получения.",
    alt: "В кафе парень сверяет адрес и время получения на экране телефона.",
  },
  {
    image: enjoy,
    title: "Заберите и наслаждайтесь",
    action: "Найти вкусное",
    text: "Хорошая еда получает второй шанс, а вы экономите и помогаете сокращать пищевые отходы.",
    alt: "Парень наслаждается сэндвичем в парке у реки.",
  },
];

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
      <div className={`page-container grid ${s.layout}`}>
        <div className={s.intro}>
          <h2
            id="how-title"
            tabIndex={-1}
          >
            Как работает <span>DamTap?</span>
          </h2>
          <p>
            Находите вкусные блюда со скидкой рядом с вами за несколько простых
            шагов.
          </p>
        </div>
        <div
          className="min-w-0"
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
                    <small>Бронирование пока недоступно.</small>
                    <Link
                      href="/offers"
                      className={buttonClass("primary", s.cta)}
                    >
                      {step.action} <ArrowRight size={17} />
                    </Link>
                  </div>
                  <div className={s.art}>
                    <div className={s.scene}>
                      <Image
                        src={step.image}
                        alt={step.alt}
                        fill
                        placeholder="blur"
                        sizes="(max-width: 700px) 100vw, (max-width: 1100px) 74vw, 670px"
                      />
                      {step.image !== details && (
                        <Image
                          className={
                            step.image === enjoy ? s.enjoy : s.discover
                          }
                          src="/brand/damtap-symbol-192.png"
                          width={64}
                          height={64}
                          alt=""
                        />
                      )}
                    </div>
                  </div>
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
                    <motion.span
                      initial={false}
                      animate={{ scale: !reduced && index === i ? 1.18 : 1 }}
                    />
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
