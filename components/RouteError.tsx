"use client";

import {
  StatusTitle,
  statusDescription,
  statusPage,
} from "@/components/ui/Status";
import { buttonClass, textLink } from "@/components/ui/actions";
import Link from "next/link";
import { RefreshCw } from "lucide-react";

export default function RouteError({ reset }: { reset: () => void }) {
  return (
    <main
      id="main"
      className={`${statusPage} catalogue-error`}
      aria-labelledby="error-title"
    >
      <StatusTitle id="error-title">
        Не удалось загрузить предложение
      </StatusTitle>
      <p
        className={statusDescription}
        role="alert"
      >
        Попробуйте ещё раз. Если ошибка повторится, вернитесь в каталог и
        выберите другое блюдо.
      </p>
      <div className="recovery-actions mt-7 flex flex-wrap items-center gap-3">
        <button
          className={buttonClass()}
          onClick={reset}
        >
          <RefreshCw
            size={18}
            aria-hidden="true"
          />
          Попробовать снова
        </button>
        <Link
          className={buttonClass("outline")}
          href="/offers"
        >
          К предложениям
        </Link>
        <Link
          className={textLink}
          href="/"
        >
          На главную
        </Link>
      </div>
    </main>
  );
}
