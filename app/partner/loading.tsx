import { panel, Standalone } from "@/features/partner/Dashboard";

export default function Loading() {
  return (
    <Standalone>
      <div
        role="status"
        className={panel + " grid gap-4 p-5"}
      >
        <p className="text-label font-bold text-muted-readable">
          Загружаем кабинет…
        </p>
        <div
          aria-hidden
          className="grid gap-2"
        >
          <div className="h-5 w-1/3 rounded-small bg-disabled" />
          <div className="h-24 rounded-small bg-surface-subtle" />
        </div>
      </div>
    </Standalone>
  );
}
