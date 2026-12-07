"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import type { FormEvent } from "react";

type Props = { query: string; onQueryChange: (query: string) => void; onSearch: () => void };

export default function Hero({ query, onQueryChange, onSearch }: Props) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch();
  }
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-inner">
      <div className="hero-copy">
        <h1 id="hero-title"><span className="hero-desktop-title"><span>Вкусно поесть.</span> <span>Приятно сэкономить.</span></span><span className="hero-mobile-title">Вкусная еда со скидкой</span></h1>
        <p><span className="hero-desktop-description">Блюда, выпечка и продукты из заведений Астаны со скидкой. Выбирай и забирай сам — дай хорошей еде ещё один шанс.</span><span className="hero-mobile-description">Блюда и выпечка из заведений Астаны.</span></p>
        <form className="food-search" onSubmit={search} role="search" aria-label="Поиск еды рядом">
          <div className="search-input-wrap"><Search size={20} aria-hidden="true" /><label htmlFor="food-search" className="sr-only">Название блюда, заведения, район или адрес</label><input id="food-search" name="query" type="search" value={query} onChange={event => onQueryChange(event.target.value)} placeholder="Что хочется сегодня?" autoComplete="off" enterKeyHint="search" /></div>
          <button className="button button-primary" type="submit">Найти еду</button>
        </form>
        <nav className="hero-shortcuts" aria-label="Быстрый выбор еды">
          <Link href="/offers?category=bakery">Выпечка</Link>
          <Link href="/offers?category=ready">Готовая еда</Link>
          <Link href="/offers" className="hero-all-offers">Все предложения <ArrowRight size={16} aria-hidden="true" /></Link>
        </nav>
      </div>
      <div className="hero-art"><Image src="/images/hero-detailed.webp" fill priority sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) 100vw, (max-width: 1247px) 92vw, 1100px" alt="Парень с пакетом свежих продуктов на фоне Астаны" className="hero-panorama" /></div>
    </div>
  </section>;
}
