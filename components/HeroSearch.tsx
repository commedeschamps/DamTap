"use client";

import { Search } from "lucide-react";
import type { FormEvent } from "react";

type Props = { query: string; onQueryChange: (query: string) => void; onSearch: () => void };

export default function HeroSearch({ query, onQueryChange, onSearch }: Props) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch();
  }

  return <form className="food-search page-container" onSubmit={search} role="search" aria-label="Поиск еды рядом">
    <div className="search-input-wrap">
      <Search size={24} aria-hidden="true" />
      <label htmlFor="food-search" className="sr-only">Название блюда, заведения, район или адрес</label>
      <input id="food-search" name="query" type="search" value={query}
        onChange={event => onQueryChange(event.target.value)}
        placeholder="Найти блюдо или заведение..." autoComplete="off" enterKeyHint="search" />
    </div>
    <button className="button button-primary" type="submit" aria-label="Найти еду">Найти<span>еду</span></button>
  </form>;
}
