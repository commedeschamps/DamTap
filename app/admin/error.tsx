"use client";

import { buttonClass } from "@/components/ui/actions";

export default function AdministrationError({ reset }: { reset: () => void }) {
  return (
    <main
      id="main"
      className="min-h-dvh bg-surface-subtle px-4 py-8 sm:px-8"
    >
      <section
        role="alert"
        className="grid max-w-xl justify-items-start gap-4 rounded-card border border-border bg-surface p-5"
      >
        <h1 className="text-title font-extrabold">
          Не удалось открыть кабинет
        </h1>
        <button
          type="button"
          className={buttonClass()}
          onClick={reset}
        >
          Повторить
        </button>
      </section>
    </main>
  );
}
