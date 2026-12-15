import { emptyState } from "@/components/ui/Status";
import { buttonClass } from "@/components/ui/actions";
import Link from "next/link";

export default function OfferNotFound() {
  return (
    <main
      className={`page-container border border-border bg-white ${emptyState()}`}
    >
      <h1>Предложение не найдено</h1>
      <p>Возможно, ссылка устарела. Посмотрите другие блюда в каталоге.</p>
      <Link
        className={buttonClass()}
        href="/offers"
      >
        Смотреть предложения
      </Link>
    </main>
  );
}
