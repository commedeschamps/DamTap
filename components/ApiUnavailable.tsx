"use client";
import { StatusTitle, statusPage } from "@/components/ui/Status";
import { buttonClass } from "@/components/ui/actions";
import { useTransition } from "react";
import { useRouter } from "next/navigation";

export default function ApiUnavailable() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <main
      id="main"
      className={`${statusPage} catalogue-error api-unavailable grid place-items-center`}
      aria-labelledby="api-error-title"
    >
      <div className="api-unavailable-content grid max-w-[40rem] justify-items-center gap-6 text-center">
        <StatusTitle id="api-error-title">
          Не удалось загрузить предложения
        </StatusTitle>
        <p
          className="max-w-[52ch] text-muted-readable"
          role="alert"
        >
          Сервис временно недоступен. Попробуйте ещё раз.
        </p>
        <button
          className={buttonClass()}
          disabled={pending}
          aria-busy={pending}
          onClick={() => startTransition(() => router.refresh())}
        >
          {pending ? "Загружаем…" : "Повторить загрузку"}
        </button>
      </div>
    </main>
  );
}
