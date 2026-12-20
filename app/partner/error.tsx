"use client";

import { buttonClass } from "@/components/ui/actions";
import { panel, Standalone } from "@/features/partner/Dashboard";

export default function PartnerError({ reset }: { reset: () => void }) {
  return (
    <Standalone>
      <section
        role="alert"
        className={panel + " grid justify-items-start gap-3 p-5"}
      >
        <h2 className="text-title font-extrabold">
          Не удалось открыть кабинет
        </h2>
        <button
          type="button"
          className={buttonClass()}
          onClick={reset}
        >
          Повторить
        </button>
      </section>
    </Standalone>
  );
}
