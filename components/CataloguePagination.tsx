import { pressable } from "./ui/actions";
import styles from "./CataloguePagination.module.css";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageSlots } from "@/features/catalogue/model/pagination";
import type { OfferPageData } from "@/features/offers/api/decoder";

type Props = Pick<OfferPageData, "page" | "size" | "totalElements"> & {
  visible: number;
  onPage: (page: number) => void;
};

const pageButton = [
  "focus-visible:outline-2 focus-visible:outline-offset-2",
  "focus-visible:outline-primary-dark",
  "grid size-9 place-items-center pointer-coarse:size-control",
  "max-[379px]:pointer-coarse:size-9",
  pressable,
  "rounded-small shadow-search bg-surface",
  "px-1 text-label font-semibold text-text",
].join(" ");

const plural = new Intl.PluralRules("ru");

export default function CataloguePagination({
  page,
  size,
  totalElements,
  visible,
  onPage,
}: Props) {
  const count = Math.ceil(totalElements / size);
  if (count <= 1 || page >= count) return null;
  const start = page * size;
  const form = plural.select(totalElements);
  const noun = form === "one" ? "предложения" : "предложений";
  return (
    <nav
      className="catalogue-pagination mt-5 text-center tabular-nums"
      aria-label="Страницы каталога"
    >
      <div
        className={`page-controls flex flex-wrap items-center justify-center gap-1.5 ${styles.pageControls}`}
      >
        <button
          className={pageButton}
          aria-label="Назад"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft
            size={18}
            aria-hidden="true"
          />
        </button>
        {pageSlots(page, count).map((slot, index) =>
          slot === "gap" ? (
            <span
              className="min-w-5 text-muted-readable"
              key={`gap-${index}`}
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <button
              className={pageButton}
              key={slot}
              aria-label={`Страница ${slot + 1}`}
              aria-current={slot === page ? "page" : undefined}
              onClick={() => {
                if (slot !== page) onPage(slot);
              }}
            >
              {slot + 1}
            </button>
          ),
        )}
        <button
          className={pageButton}
          aria-label="Далее"
          disabled={page === count - 1}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight
            size={18}
            aria-hidden="true"
          />
        </button>
      </div>
      <p className="mt-2 text-meta text-muted-readable">
        {"Показано "}
        {visible
          ? `${start + 1}–${Math.min(start + visible, totalElements)}`
          : 0}
        {" из "}
        {totalElements} {noun}
      </p>
    </nav>
  );
}
