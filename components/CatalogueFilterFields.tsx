"use client";
import * as Slider from "@radix-ui/react-slider";
import { Check, ChevronDown, LocateFixed } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { PRICE_LIMIT, type CatalogueFilters } from "@/features/catalogue/model/filters";
import { formatPrice } from "@/features/offers/model/price";

import { priceScaleMaximum, readPriceDraft, type PriceDraft } from "@/features/catalogue/model/price-range";

export function PriceFilterFields({ draft, onChange, bounds }: { draft: PriceDraft; onChange: (draft: PriceDraft) => void; bounds: { min: number; max: number } | null }) {
  const id = useId();
  const { min, max, error } = readPriceDraft(draft);
  const [ceiling, setCeiling] = useState(() => priceScaleMaximum(draft, Math.max(1, bounds?.max ?? PRICE_LIMIT)));
  const floor = 0;
  const change = (next: PriceDraft) => {
    setCeiling(previous => priceScaleMaximum(next, previous));
    onChange(next);
  };
  const sliderMin = Math.max(floor, Math.min(ceiling, Number.isFinite(min) ? min : floor));
  const sliderMax = Math.max(sliderMin, Math.min(ceiling, Number.isFinite(max) ? max : ceiling));
  return <>
    <div className="price-inputs">
      <label htmlFor={`${id}-min`}><span>От, ₸</span><input id={`${id}-min`} type="number" inputMode="numeric" min={0} max={PRICE_LIMIT} step={1} placeholder="0" value={draft.lower} onChange={event => change({ ...draft, lower: event.target.value })} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} /></label>
      <label htmlFor={`${id}-max`}><span>До, ₸</span><input id={`${id}-max`} type="number" inputMode="numeric" min={0} max={PRICE_LIMIT} step={1} placeholder="Без лимита" value={draft.upper} onChange={event => change({ ...draft, upper: event.target.value })} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} /></label>
    </div>
    <Slider.Root className="price-slider" min={floor} max={ceiling} step={1} minStepsBetweenThumbs={0} disabled={!!error} value={[sliderMin, sliderMax]} onValueChange={([lower, upper]) => {
      if (lower === undefined || upper === undefined) return;
      change({ lower: lower === sliderMin ? draft.lower : lower === floor ? "" : String(lower), upper: upper === sliderMax ? draft.upper : upper === ceiling ? "" : String(upper) });
    }}>
      <Slider.Track className="price-slider-track"><Slider.Range className="price-slider-range" /></Slider.Track>
      <Slider.Thumb className="price-slider-thumb" aria-label="Минимальная цена" aria-valuetext={formatPrice(sliderMin)} />
      <Slider.Thumb className="price-slider-thumb" aria-label="Максимальная цена" aria-valuetext={draft.upper === "" ? "Без ограничения" : formatPrice(sliderMax)} />
    </Slider.Root>

    <p className="price-error" id={`${id}-error`} role="status">{error}</p>
  </>;
}
function FilterSelect({ label, value, children, onChange }: {
  label: string; value: string | number; children: ReactNode; onChange: (value: string) => void;
}) {
  // Chromium can match :focus-visible on a native select even after a pointer click.
  const [pointerFocus, setPointerFocus] = useState(false);
  const id = useId();
  return <div className="filter-select">
    <label htmlFor={id}>{label}</label>
    <span className="native-select">
      <select id={id} value={value} data-pointer-focus={pointerFocus || undefined}
        onPointerDown={() => setPointerFocus(true)}
        onKeyDown={() => setPointerFocus(false)}
        onBlur={() => setPointerFocus(false)}
        onChange={event => onChange(event.target.value)}>{children}</select>
      <ChevronDown aria-hidden="true" size={16} />
    </span>
  </div>;
}

export function DistrictFilterFields({ value, districts, onChange }: { value: string; districts: string[]; onChange: (value: string) => void }) {
  return <FilterSelect label="Район" value={value} onChange={onChange}>
    {["", ...new Set([...districts, ...(value ? [value] : [])])].map(district => <option key={district} value={district}>{district || "Все районы"}</option>)}
  </FilterSelect>;
}
export type NearbyState = { ready: boolean; pending: boolean; error: string; locate: (onSuccess: () => void) => void; clear: () => void };
export function NearbyFilterFields({ filters, nearby, applied, onChange }: {
  filters: Pick<CatalogueFilters, "nearby" | "radius" | "sort">;
  nearby: NearbyState;
  applied: boolean;
  onChange: (value: Partial<CatalogueFilters>) => void;
}) {
  const statusId = useId();
  const selected = filters.nearby && nearby.ready;
  const active = applied && nearby.ready;
  function toggle() {
    if (selected) onChange({ nearby: false, radius: 3, sort: filters.sort === "distance" ? "recommended" : filters.sort });
    else if (nearby.ready) onChange({ nearby: true });
    else nearby.locate(() => onChange({ nearby: true }));
  }
  return <>
    <button type="button" className="nearby-toggle" aria-pressed={active}
      aria-describedby={statusId} aria-busy={nearby.pending} disabled={nearby.pending} onClick={toggle}>
      <LocateFixed size={18} aria-hidden="true" />Рядом со мной
      {active && <Check size={18} aria-hidden="true" />}
    </button>
    <p className="nearby-status" id={statusId} role="status">{nearby.pending ? "Определяем местоположение…"
      : selected !== active ? (selected ? "Примените фильтры для поиска рядом." : "Примените фильтры, чтобы отключить поиск рядом.") : ""}</p>
    {selected && <RadiusControl radius={filters.radius} onChange={radius => onChange({ radius })} />}
    {nearby.error && <p className="location-error" role="alert">{nearby.error}</p>}
  </>;
}
export function PickupFilterFields({ filters, onChange }: { filters: Pick<CatalogueFilters, "now" | "soon">; onChange: (value: Partial<CatalogueFilters>) => void }) {
  return <>
    <label className="filter-option"><input type="checkbox" checked={filters.now} onChange={event => onChange({ now: event.target.checked })} /><span>Можно забрать сейчас</span></label>
    <label className="filter-option"><input type="checkbox" checked={filters.soon} onChange={event => onChange({ soon: event.target.checked })} /><span>Закончатся в течение 2 часов</span></label>
  </>;
}
export function RadiusControl({ radius, onChange }: { radius: number; onChange: (radius: number) => void }) {
  return <FilterSelect label="Радиус поиска" value={radius} onChange={value => onChange(Number(value))}>
    {[1, 3, 5].map(value => <option key={value} value={value}>{value} км</option>)}
  </FilterSelect>;
}
