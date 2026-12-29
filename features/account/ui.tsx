import Link from "next/link";
import { PackageOpen } from "lucide-react";
import { buttonClass } from "@/components/ui/actions";

export const panel =
  "rounded-business border border-border bg-white/50 p-5 phone:p-4";
export function AccountEmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="grid justify-items-start gap-3 rounded-card bg-surface-subtle p-6">
      <PackageOpen
        size={28}
        aria-hidden="true"
        className="text-primary"
      />
      <h3 className="text-title font-bold">{title}</h3>
      <p className="max-w-prose text-label text-muted-readable">
        {description}
      </p>
      <Link
        href="/offers"
        className={buttonClass("outline")}
      >
        Найти предложения
      </Link>
    </div>
  );
}
export function AccountSkeleton() {
  return (
    <div
      role="status"
      className="grid gap-4"
      aria-label="Загружаем аккаунт"
    >
      <span className="sr-only">Загружаем…</span>
      {[0, 1].map((value) => (
        <div
          key={value}
          className="h-44 rounded-card bg-surface-subtle motion-safe:animate-pulse"
        />
      ))}
    </div>
  );
}
