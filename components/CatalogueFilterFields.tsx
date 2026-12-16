"use client";
import { field, inputField } from "./ui/fields";
import styles from "./CatalogueFilterFields.module.css";
import * as Slider from "@radix-ui/react-slider";
import { Check, ChevronDown, LocateFixed } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import {
  PRICE_LIMIT,
  type CatalogueFilters,
} from "@/features/catalogue/model/filters";
import { formatPrice } from "@/features/offers/model/price";

import {
  priceScaleMaximum,
  readPriceDraft,
  type PriceDraft,
} from "@/features/catalogue/model/price-range";

const filterOption = [
  "filter-option flex min-h-control cursor-pointer items-center gap-2",
  "py-1 text-meta leading-(--leading-meta)",
  "has-checked:font-bold has-checked:text-primary-dark",
  "[&_span]:wrap-anywhere",
].join(" ");

export function PriceFilterFields({
  draft,
  onChange,
  bounds,
}: {
  draft: PriceDraft;
  onChange: (draft: PriceDraft) => void;
  bounds: { min: number; max: number } | null;
}) {
  const id = useId();
  const { min, max, error } = readPriceDraft(draft);
  const [scale, setScale] = useState(() => priceScaleMaximum(draft, 3000));
  const ceiling = Math.max(scale, bounds?.max ?? 0);
  const floor = 0;
  const change = (next: PriceDraft) => {
    setScale((previous) => priceScaleMaximum(next, previous));
    onChange(next);
  };
  const sliderMin = Math.max(
    floor,
    Math.min(ceiling, Number.isFinite(min) ? min : floor),
  );
  const sliderMax = Math.max(
    sliderMin,
    Math.min(ceiling, Number.isFinite(max) ? max : ceiling),
  );
  return (
    <>
      <div
        className={`price-inputs grid grid-cols-2 gap-2 ${styles.priceInputs}`}
      >
        <label
          className="min-w-0 text-meta text-muted-readable"
          htmlFor={`${id}-min`}
        >
          <span className="sr-only">От, ₸</span>
          <input
            className={inputField}
            id={`${id}-min`}
            type="number"
            inputMode="numeric"
            min={0}
            max={PRICE_LIMIT}
            step={1}
            placeholder="0"
            value={draft.lower}
            onChange={(event) =>
              change({ ...draft, lower: event.target.value })
            }
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        </label>
        <label
          className="min-w-0 text-meta text-muted-readable"
          htmlFor={`${id}-max`}
        >
          <span className="sr-only">До, ₸</span>
          <input
            className={inputField}
            id={`${id}-max`}
            type="number"
            inputMode="numeric"
            min={0}
            max={PRICE_LIMIT}
            step={1}
            placeholder="Без лимита"
            value={draft.upper}
            onChange={(event) =>
              change({ ...draft, upper: event.target.value })
            }
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        </label>
      </div>
      <Slider.Root
        className={`price-slider ${styles.priceSlider}`}
        min={floor}
        max={ceiling}
        step={1}
        minStepsBetweenThumbs={0}
        disabled={!!error}
        value={[sliderMin, sliderMax]}
        onValueChange={([lower, upper]) => {
          if (lower === undefined || upper === undefined) return;
          change({
            lower:
              lower === sliderMin
                ? draft.lower
                : lower === floor
                  ? ""
                  : String(lower),
            upper:
              upper === sliderMax
                ? draft.upper
                : upper === ceiling
                  ? ""
                  : String(upper),
          });
        }}
      >
        <Slider.Track
          className={`price-slider-track ${styles.priceSliderTrack}`}
        >
          <Slider.Range
            className={`price-slider-range ${styles.priceSliderRange}`}
          />
        </Slider.Track>
        <Slider.Thumb
          className={`price-slider-thumb ${styles.priceSliderThumb}`}
          aria-label="Минимальная цена"
          aria-valuetext={formatPrice(sliderMin)}
        />
        <Slider.Thumb
          className={`price-slider-thumb ${styles.priceSliderThumb}`}
          aria-label="Максимальная цена"
          aria-valuetext={
            draft.upper === "" ? "Без ограничения" : formatPrice(sliderMax)
          }
        />
      </Slider.Root>

      <div className="grid grid-cols-3 gap-1">
        {[1000, 2000, 3000].map((limit) => (
          <button
            key={limit}
            type="button"
            aria-pressed={max === limit}
            className={[
              "min-h-10 rounded-small border border-border bg-surface",
              "text-caption font-semibold whitespace-nowrap",
              "shadow-search hover:border-primary",
              "aria-pressed:border-primary aria-pressed:bg-green-soft",
            ].join(" ")}
            onClick={() =>
              change({
                lower: min > limit ? "" : draft.lower,
                upper: max === limit ? "" : String(limit),
              })
            }
          >
            до {formatPrice(limit)}
          </button>
        ))}
      </div>
      <p
        className="price-error text-meta text-error empty:hidden"
        id={`${id}-error`}
        role="status"
      >
        {error}
      </p>
    </>
  );
}

function FilterSelect({
  label,
  value,
  children,
  onChange,
}: {
  label: string;
  value: string | number;
  children: ReactNode;
  onChange: (value: string) => void;
}) {
  // Chromium can match :focus-visible on a native select even after a pointer click.
  const [pointerFocus, setPointerFocus] = useState(false);
  const id = useId();
  return (
    <div className="filter-select grid min-w-0 gap-1 text-meta text-muted-readable">
      <label
        className={label === "Район" ? "sr-only" : undefined}
        htmlFor={id}
      >
        {label}
      </label>
      <span
        className={`native-select grid min-w-0 items-center ${styles.nativeSelect}`}
      >
        <select
          className={inputField}
          id={id}
          value={value}
          data-pointer-focus={pointerFocus || undefined}
          onPointerDown={() => setPointerFocus(true)}
          onKeyDown={() => setPointerFocus(false)}
          onBlur={() => setPointerFocus(false)}
          onChange={(event) => onChange(event.target.value)}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          size={16}
        />
      </span>
    </div>
  );
}

export function DistrictFilterFields({
  value,
  districts,
  onChange,
}: {
  value: string;
  districts: string[];
  onChange: (value: string) => void;
}) {
  return (
    <FilterSelect
      label="Район"
      value={value}
      onChange={onChange}
    >
      {["", ...new Set([...districts, ...(value ? [value] : [])])].map(
        (district) => (
          <option
            key={district}
            value={district}
          >
            {district || "Все районы"}
          </option>
        ),
      )}
    </FilterSelect>
  );
}

export type NearbyState = {
  ready: boolean;
  pending: boolean;
  error: string;
  locate: (onSuccess: () => void) => void;
  clear: () => void;
};

export function NearbyFilterFields({
  filters,
  nearby,
  applied,
  onChange,
}: {
  filters: Pick<CatalogueFilters, "nearby" | "radius" | "sort">;
  nearby: NearbyState;
  applied: boolean;
  onChange: (value: Partial<CatalogueFilters>) => void;
}) {
  const statusId = useId();
  const selected = filters.nearby && nearby.ready;
  const active = applied && nearby.ready;
  function toggle() {
    if (selected)
      onChange({
        nearby: false,
        radius: 3,
        sort: filters.sort === "distance" ? "recommended" : filters.sort,
      });
    else if (nearby.ready) onChange({ nearby: true });
    else nearby.locate(() => onChange({ nearby: true }));
  }
  return (
    <>
      <button
        type="button"
        className={`nearby-toggle mt-3 w-full ${styles.nearbyToggle} ${field}`}
        aria-pressed={active}
        aria-describedby={statusId}
        aria-busy={nearby.pending}
        disabled={nearby.pending}
        onClick={toggle}
      >
        <LocateFixed
          size={18}
          aria-hidden="true"
        />
        Рядом со мной
        {active && (
          <Check
            size={18}
            aria-hidden="true"
          />
        )}
      </button>
      <p
        className={`nearby-status mt-2 text-meta text-muted-readable empty:hidden ${styles.nearbyStatus}`}
        id={statusId}
        role="status"
      >
        {nearby.pending
          ? "Определяем местоположение…"
          : selected !== active
            ? selected
              ? "Примените фильтры для поиска рядом."
              : "Примените фильтры, чтобы отключить поиск рядом."
            : ""}
      </p>
      {selected && (
        <RadiusControl
          radius={filters.radius}
          onChange={(radius) => onChange({ radius })}
        />
      )}
      {nearby.error && (
        <p
          className="location-error max-w-[65ch]"
          role="alert"
        >
          {nearby.error}
        </p>
      )}
    </>
  );
}

export function PickupFilterFields({
  filters,
  onChange,
}: {
  filters: Pick<CatalogueFilters, "now" | "soon">;
  onChange: (value: Partial<CatalogueFilters>) => void;
}) {
  return (
    <>
      <label className={filterOption}>
        <input
          className="size-4.5 shrink-0 accent-primary"
          type="checkbox"
          checked={filters.now}
          onChange={(event) => onChange({ now: event.target.checked })}
        />
        <span>Можно забрать сейчас</span>
      </label>
      <label className={filterOption}>
        <input
          className="size-4.5 shrink-0 accent-primary"
          type="checkbox"
          checked={filters.soon}
          onChange={(event) => onChange({ soon: event.target.checked })}
        />
        <span>Закончатся в течение 2 часов</span>
      </label>
    </>
  );
}

export function RadiusControl({
  radius,
  onChange,
}: {
  radius: number;
  onChange: (radius: number) => void;
}) {
  return (
    <FilterSelect
      label="Радиус поиска"
      value={radius}
      onChange={(value) => onChange(Number(value))}
    >
      {[1, 3, 5].map((value) => (
        <option
          key={value}
          value={value}
        >
          {value} км
        </option>
      ))}
    </FilterSelect>
  );
}
