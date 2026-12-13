"use client";

import Image from "next/image";
import panorama from "@/public/images/hero-detailed.webp";
import { Search } from "lucide-react";
import type { FormEvent } from "react";

type Props = { query: string; onQueryChange: (query: string) => void; onSearch: () => void };

export default function Hero({ query, onQueryChange, onSearch }: Props) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch();
  }

  return <section className="hero page-container" aria-labelledby="hero-title">
    <div className="hero-art">
      <Image src={panorama} fill priority
        sizes="(max-width: 767px) 165vw, (max-width: 1360px) 100vw, 1280px"
        alt="Парень с пакетом свежих продуктов на набережной Астаны у Байтерека"
        className="hero-panorama" />
      <svg className="hero-edge" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 49 C135 -46 180 95 419 43 S640 63 775 42 S855 98 1050 29 Q1140 -8 1200 22 V62 H0Z" />
      </svg>
    </div>
    <h1 id="hero-title">Хорошая еда. <span>По хорошей цене.</span></h1>
    <p>Забирайте любимые блюда из заведений Астаны со скидкой.</p>
    <form className="food-search" onSubmit={search} role="search" aria-label="Поиск еды рядом">
      <div className="search-input-wrap">
        <Search size={24} aria-hidden="true" />
        <label htmlFor="food-search" className="sr-only">Название блюда, заведения, район или адрес</label>
        <input id="food-search" name="query" type="search" value={query}
          onChange={event => onQueryChange(event.target.value)}
          placeholder="Что хочется сегодня?" autoComplete="off" enterKeyHint="search" />
      </div>
      <button className="button button-primary" type="submit">Найти еду</button>
    </form>
  </section>;
}
