import { Clock3, Flame, MapPin, Wallet, Check } from "lucide-react";
import {
  PRICE_LIMIT,
  type CatalogueFilters,
} from "@/features/catalogue/model/filters";
import type { NearbyState } from "./CatalogueFilterFields";

export default function SmartCollections({
  filters,
  nearby,
  onChange,
}: {
  filters: CatalogueFilters;
  nearby: NearbyState;
  onChange: (change: Partial<CatalogueFilters>) => void;
}) {
  const discount = filters.sort === "discount";
  const budget = filters.max === 1000;
  const local = filters.nearby && nearby.ready;
  function toggleLocation() {
    if (local) {
      nearby.clear();
      onChange({
        nearby: false,
        radius: 3,
        sort: filters.sort === "distance" ? "recommended" : filters.sort,
      });
      return;
    }
    const enable = () => onChange({ nearby: true });
    if (nearby.ready) enable();
    else nearby.locate(enable);
  }
  const choices = [
    {
      title: "Самые выгодные",
      subtitle: "Максимальные скидки",
      icon: Flame,
      color: "bg-sale-soft text-sale-text [&>svg:first-child]:fill-discount",
      selected: discount,
      action: () => onChange({ sort: discount ? "recommended" : "discount" }),
    },
    {
      title: "До 1 000 ₸",
      subtitle: "Выгодный перекус",
      icon: Wallet,
      color: "bg-green-soft text-success",
      selected: budget,
      action: () =>
        onChange({
          max: budget ? PRICE_LIMIT : 1000,
          min: filters.min > 1000 ? 0 : filters.min,
        }),
    },
    {
      title: "Успей забрать",
      subtitle: "Скоро закончатся",
      icon: Clock3,
      color: "bg-sky-soft text-primary",
      selected: filters.soon,
      action: () => onChange({ soon: !filters.soon }),
    },
    {
      title: "Рядом с тобой",
      subtitle: nearby.pending ? "Определяем…" : "Ближайшие места",
      icon: MapPin,
      color: "bg-sage text-success",
      selected: local,
      action: toggleLocation,
      pending: nearby.pending,
    },
  ];
  return (
    <div
      role="group"
      aria-label="Подборки предложений"
      className="mt-4 grid grid-cols-4 gap-4 laptop:gap-2 phone:mt-3 phone:grid-cols-2"
    >
      {choices.map(
        ({ title, subtitle, icon: Icon, color, selected, action, pending }) => (
          <button
            key={title}
            type="button"
            aria-pressed={selected}
            disabled={pending}
            aria-busy={pending}
            onClick={action}
            className={[
              "relative flex min-h-16 items-center gap-5",
              "rounded-card px-7 py-2",
              "text-left shadow-search",
              "transition duration-(--motion-fast)",
              "hover:shadow-button hover:ring-1 hover:ring-primary",
              "active:brightness-95 aria-pressed:ring-2 aria-pressed:ring-primary",
              "aria-pressed:ring-inset",
              "laptop:gap-3 laptop:px-4",
              "compact:gap-1.5 compact:px-2",
              "phone:min-h-14 narrow:gap-1",
              color,
            ].join(" ")}
          >
            <Icon
              aria-hidden="true"
              className="size-8 shrink-0 compact:size-5"
            />
            <span className="grid gap-0.5 leading-snug">
              <strong className="text-body font-extrabold text-text compact:text-meta narrow:text-caption">
                {title}
              </strong>
              <span className="text-meta font-medium text-muted-readable compact:text-caption compact:tracking-tight">
                {subtitle}
              </span>
            </span>
            {selected && (
              <Check
                aria-hidden="true"
                size={16}
                className="absolute top-1.5 right-2 text-primary-dark compact:hidden"
              />
            )}
          </button>
        ),
      )}
    </div>
  );
}
