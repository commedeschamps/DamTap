import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Страница не найдена — DamTap" };

export default function NotFound() {
  return <main id="main" className="page-container catalogue-error" aria-labelledby="not-found-title">
    <h1 id="not-found-title">Страница не найдена</h1>
    <p>Возможно, адрес изменился или в ссылке есть опечатка. Найдите блюдо в каталоге или вернитесь на главную.</p>
    <div className="recovery-actions"><Link className="button button-primary" href="/offers">Смотреть предложения</Link><Link className="button button-outline" href="/">На главную</Link></div>
  </main>;
}
