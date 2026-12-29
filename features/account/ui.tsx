import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, Heart } from "lucide-react";

import { buttonClass, textLink } from "@/components/ui/actions";

export function AccountHeading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="grid gap-2">
      <h1 className="text-page leading-tight font-extrabold tracking-tight wrap-anywhere">
        {title}
      </h1>
      {children}
    </header>
  );
}

export function AccountEmptyState({
  title,
  description,
  kind = "reservations",
  nested = false,
  action = (
    <Link
      href="/offers"
      className={textLink}
    >
      Найти предложения
    </Link>
  ),
}: {
  title: string;
  description: string;
  kind?: "reservations" | "favorites";
  nested?: boolean;
  action?: ReactNode;
}) {
  const Heading = nested ? "h3" : "h2";
  const Icon = kind === "favorites" ? Heart : CalendarDays;
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4 border-y border-border py-8 sm:gap-5 sm:py-10">
      <Icon
        size={24}
        strokeWidth={1.5}
        className="mt-0.5 text-primary"
        aria-hidden="true"
      />
      <div className="grid justify-items-start gap-1.5">
        <Heading className="text-body font-extrabold">{title}</Heading>
        <p className="max-w-prose text-label leading-relaxed text-muted-readable">
          {description}
        </p>
        {action}
      </div>
    </div>
  );
}

export function AccountLoadError({
  children,
  retry,
}: {
  children: ReactNode;
  retry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-x-4 border-y border-border py-2 text-label text-error"
    >
      <p>{children}</p>
      <button
        className={buttonClass("outline", "px-4")}
        onClick={retry}
      >
        Повторить
      </button>
    </div>
  );
}

export function AccountSkeleton() {
  return (
    <div
      role="status"
      className="divide-y divide-border border-y border-border"
      aria-label="Загрузка"
    >
      <span className="sr-only">Загружаем…</span>
      {[0, 1].map((index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex items-center gap-4 py-4 motion-safe:animate-pulse"
        >
          <span className="size-12 shrink-0 rounded-button bg-surface-subtle" />
          <span className="grid w-full max-w-64 gap-2">
            <span className="h-3 rounded-small bg-surface-subtle" />
            <span className="h-3 w-2/3 rounded-small bg-surface-subtle" />
          </span>
        </div>
      ))}
    </div>
  );
}
