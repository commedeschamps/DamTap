"use client";

import styles from "./HeroSearch.module.css";
import { buttonClass } from "@/components/ui/actions";
import { Search } from "lucide-react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import useSearchHistory from "./useSearchHistory";

export default function HeroSearch() {
  const router = useRouter();
  const { remember } = useSearchHistory();

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("q");
    const query = typeof value === "string" ? value.trim() : "";
    if (query) remember(query);
    router.push(query ? `/offers?q=${encodeURIComponent(query)}` : "/offers");
  }

  return (
    <form
      className={[
        "food-search page-container mt-6 flex items-center gap-2",
        "rounded-pill border border-border bg-white",
        "p-2 shadow-search phone:mt-4 phone:gap-1 phone:p-1",
        styles.foodSearch,
      ].join(" ")}
      action="/offers"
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
          name="q"
          maxLength={200}
          type="search"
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
