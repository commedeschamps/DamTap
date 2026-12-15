"use client";

import styles from "./HeroSearch.module.css";
import { buttonClass } from "@/components/ui/actions";
import { Search } from "lucide-react";
import type { FormEvent } from "react";

type Props = {
  query: string;
  onQueryChange: (query: string) => void;
  onSearch: () => void;
};

export default function HeroSearch({ query, onQueryChange, onSearch }: Props) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch();
  }

  return (
    <form
      className={[
        "food-search page-container mt-6 flex items-center gap-2",
        "rounded-pill border border-border bg-white",
        "p-2 shadow-search phone:mt-4 phone:gap-1 phone:p-1",
        styles.foodSearch,
      ].join(" ")}
      onSubmit={search}
      role="search"
      aria-label="Поиск еды рядом"
    >
      <div
        className={`search-input-wrap flex min-w-0 flex-1 items-center gap-4 pl-4 phone:gap-2 phone:pl-2 ${styles.searchInputWrap}`}
      >
        <Search
          className="shrink-0 text-primary phone:w-5 narrow:hidden"
          size={24}
          aria-hidden="true"
        />
        <label
          htmlFor="food-search"
          className="sr-only"
        >
          Название блюда, заведения, район или адрес
        </label>
        <input
          className={[
            "h-12 w-full min-w-0 border-0 bg-transparent",
            "text-value phone:h-11 phone:text-body phone:placeholder:text-label",
            "narrow:placeholder:text-meta",
          ].join(" ")}
          id="food-search"
          name="query"
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Найти блюдо или заведение..."
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>
      <button
        className={buttonClass()}
        type="submit"
        aria-label="Найти еду"
      >
        Найти<span>еду</span>
      </button>
    </form>
  );
}
