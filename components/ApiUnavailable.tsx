"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
export default function ApiUnavailable() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <main id="main" className="page-container catalogue-error api-unavailable" aria-labelledby="api-error-title">
    <div className="api-unavailable-content">
      <h1 id="api-error-title">Не удалось загрузить предложения</h1>
      <p role="alert">Сервис временно недоступен. Попробуйте ещё раз.</p>
      <button className="button button-primary" disabled={pending} aria-busy={pending} onClick={() => startTransition(() => router.refresh())}>{pending ? "Загружаем…" : "Повторить загрузку"}</button>
    </div>
  </main>;
}
