import { X } from "lucide-react";
import { pressable } from "./ui/actions";

type Props = { label: string; onRemove: () => void };

export default function FilterChip({ label, onRemove }: Props) {
  return (
    <button
      type="button"
      className={[
        "filter-chip inline-flex min-h-control max-w-full items-center gap-2",
        "rounded-pill bg-green-soft px-3 py-2 text-left",
        "text-meta leading-(--leading-ui) text-primary-dark",
        "hover:bg-sage motion-safe:starting:opacity-0",
        pressable,
      ].join(" ")}
      onClick={onRemove}
      aria-label={`Убрать фильтр: ${label}`}
    >
      <span className="min-w-0 wrap-anywhere">{label}</span>
      <X
        className="shrink-0"
        size={14}
        aria-hidden="true"
      />
    </button>
  );
}
