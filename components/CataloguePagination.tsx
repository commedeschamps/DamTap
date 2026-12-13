import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageSlots } from "@/features/catalogue/model/pagination";
import type { OfferPageData } from "@/features/offers/api/decoder";

type Props = Pick<OfferPageData, "page" | "size" | "totalElements"> & {
  visible: number;
  onPage: (page: number) => void;
};

const plural = new Intl.PluralRules("ru");

export default function CataloguePagination({ page, size, totalElements, visible, onPage }: Props) {
  const count = Math.ceil(totalElements / size);
  if (count <= 1 || page >= count) return null;
  const start = page * size;
  const form = plural.select(totalElements);
  const noun = form === "one" ? "предложения" : "предложений";
  return <nav className="catalogue-pagination" aria-label="Страницы каталога">
    <div className="page-controls">
      <button aria-label="Назад" disabled={page === 0} onClick={() => onPage(page - 1)}>
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      {pageSlots(page, count).map((slot, index) => slot === "gap"
        ? <span key={`gap-${index}`} aria-hidden="true">…</span>
        : <button key={slot} aria-label={`Страница ${slot + 1}`}
            aria-current={slot === page ? "page" : undefined}
            onClick={() => { if (slot !== page) onPage(slot); }}>{slot + 1}</button>)}
      <button aria-label="Далее" disabled={page === count - 1} onClick={() => onPage(page + 1)}>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </div>
    <p>Показано {visible ? `${start + 1}–${Math.min(start + visible, totalElements)}` : 0} из {totalElements} {noun}</p>
  </nav>;
}
