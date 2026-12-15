"use client";
import { field } from "./ui/fields";
import overlay from "./ui/Overlay.module.css";
import styles from "./CatalogueFilters.module.css";
import { buttonClass, iconButton, textLink } from "@/components/ui/actions";
import { toast } from "sonner";
import { SlidersHorizontal, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import {
  PRICE_LIMIT,
  type CatalogueFilters,
} from "@/features/catalogue/model/filters";
import {
  DistrictFilterFields,
  PickupFilterFields,
  PriceFilterFields,
  NearbyFilterFields,
  type NearbyState,
} from "./CatalogueFilterFields";

import {
  priceDraft,
  readPriceDraft,
} from "@/features/catalogue/model/price-range";

type Props = {
  filters: CatalogueFilters;
  districts: string[];
  bounds: { min: number; max: number } | null;
  activeCount: number;
  onChange: (value: Partial<CatalogueFilters>) => void;
  onReset: () => void;
  nearby: NearbyState;
  mobileSort: ReactNode;
};

type FormProps = Omit<Props, "mobileSort"> & { close?: () => void };

function FilterForm({
  filters,
  districts,
  bounds,
  onChange,
  nearby,
  close,
  onReset,
  activeCount,
}: FormProps) {
  const [draft, setDraft] = useState(filters);
  const [price, setPrice] = useState(() => priceDraft(filters));
  const values = readPriceDraft(price);
  const update = (value: Partial<CatalogueFilters>) =>
    setDraft((previous) => ({ ...previous, ...value }));
  const blocked =
    !!values.error || nearby.pending || (draft.nearby && !nearby.ready);
  function resetDraft() {
    setDraft({
      ...filters,
      q: "",
      category: "all",
      min: 0,
      max: PRICE_LIMIT,
      district: "",
      now: false,
      soon: false,
      nearby: false,
      radius: 3,
      favorites: false,
      sort: "recommended",
    });
    setPrice({ lower: "", upper: "" });
  }
  const appliedPrice = priceDraft(filters);
  const dirty =
    draft.district !== filters.district ||
    draft.now !== filters.now ||
    draft.soon !== filters.soon ||
    draft.nearby !== filters.nearby ||
    draft.radius !== filters.radius ||
    price.lower !== appliedPrice.lower ||
    price.upper !== appliedPrice.upper;
  return (
    <form
      className={`catalogue-filter-form flex min-h-0 flex-1 flex-col ${styles.catalogueFilterForm}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (blocked) return;
        onChange({ ...draft, min: values.min, max: values.max });
        if (!draft.nearby) nearby.clear();
        close?.();
      }}
    >
      {!close && (
        <div className="sidebar-heading mb-3 flex min-h-control items-center justify-between gap-2">
          <h2
            className="flex items-center gap-2 text-value font-extrabold tracking-normal"
            id="catalogue-filters-title"
          >
            <SlidersHorizontal
              size={20}
              aria-hidden="true"
              className="text-primary-dark"
            />
            Фильтры
          </h2>
          {(activeCount > 0 ||
            dirty ||
            filters.sort !== "recommended" ||
            nearby.pending ||
            nearby.error) && (
            <button
              type="button"
              className={textLink}
              onClick={() => {
                resetDraft();
                onReset();
              }}
            >
              Сбросить
            </button>
          )}
        </div>
      )}
      <div
        className={
          close
            ? "drawer-body min-h-0 flex-1 scroll-py-4 overflow-y-auto overscroll-contain px-6 pt-3 pb-6"
            : `sidebar-fields ${styles.sidebarFields}`
        }
      >
        <fieldset>
          <legend>Цена, ₸</legend>
          <PriceFilterFields
            draft={price}
            onChange={setPrice}
            bounds={bounds}
          />
        </fieldset>
        <fieldset>
          <legend>Местоположение</legend>
          <DistrictFilterFields
            districts={districts}
            value={draft.district}
            onChange={(district) => update({ district })}
          />
          <NearbyFilterFields
            applied={filters.nearby}
            filters={draft}
            nearby={close ? nearby : { ...nearby, error: "" }}
            onChange={update}
          />
        </fieldset>
        <fieldset>
          <legend>Самовывоз</legend>
          <PickupFilterFields
            filters={draft}
            onChange={update}
          />
        </fieldset>
      </div>
      <div
        className={
          close
            ? [
                "drawer-footer flex shrink-0 flex-wrap items-center gap-4",
                "border-t border-border bg-white px-6 pt-4",
                "pb-[calc(var(--space-4)+env(safe-area-inset-bottom))]",
                styles.drawerFooter,
              ].join(" ")
            : `sidebar-actions mt-3 ${styles.sidebarActions}`
        }
      >
        {close && (
          <button
            type="button"
            className={textLink}
            onClick={resetDraft}
          >
            Сбросить
          </button>
        )}
        <button
          type="submit"
          className={buttonClass()}
          disabled={blocked}
        >
          {close ? "Применить фильтры" : "Применить"}
        </button>
      </div>
    </form>
  );
}

function MobileFilters(props: Props) {
  const { filters, nearby, activeCount } = props;
  const [open, setOpen] = useState(false);
  const [Drawer, setDrawer] = useState<typeof import("vaul").Drawer>();
  const [loading, setLoading] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  async function showFilters() {
    if (loading) return;
    if (!Drawer) {
      setLoading(true);
      try {
        const vaul = await import("vaul");
        setDrawer(vaul.Drawer);
      } catch {
        toast.error("Не удалось загрузить фильтры. Попробуйте ещё раз.", {
          id: "filter-load",
        });
        return;
      } finally {
        setLoading(false);
      }
    }
    setOpen(true);
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-busy={loading}
        data-state={open ? "open" : "closed"}
        onClick={() => void showFilters()}
        className={[
          "catalogue-filter-button mobile-filter-trigger inline-flex",
          "min-h-control max-w-full flex-none items-center justify-center",
          "gap-2 text-left font-semibold",
          "hover:bg-green-soft data-[state=open]:bg-green-soft",
          "[&>svg]:shrink-0",
          field,
        ].join(" ")}
      >
        <SlidersHorizontal
          size={18}
          aria-hidden="true"
        />
        {loading ? "Загрузка…" : "Фильтры"}
        {activeCount > 0 && (
          <span className="filter-count phone:min-w-6 phone:text-center phone:text-primary-dark phone:tabular-nums">
            {activeCount}
          </span>
        )}
      </button>
      {Drawer && (
        <Drawer.Root
          open={open}
          onOpenChange={(value) => {
            if (!value && !filters.nearby) nearby.clear();
            setOpen(value);
          }}
          handleOnly
          autoFocus
          disablePreventScroll={false}
          shouldScaleBackground={false}
        >
          <Drawer.Portal>
            <Drawer.Overlay
              className={`filter-overlay ${overlay.filterOverlay}`}
            />
            <Drawer.Content
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                trigger.current?.focus({ preventScroll: true });
              }}
              className={[
                "filter-drawer vaul-filter-drawer fixed inset-x-0 bottom-0 z-41",
                "mx-auto flex max-h-[90dvh] w-full max-w-[560px] flex-col",
                "overscroll-contain rounded-t-business bg-cream",
                "text-text shadow-dialog",
              ].join(" ")}
              aria-describedby={undefined}
            >
              <div className="drawer-handle-area flex min-h-7 shrink-0 items-center justify-center pt-2">
                <Drawer.Handle
                  className="drawer-handle"
                  aria-label="Потяните вниз, чтобы закрыть фильтры"
                />
              </div>
              <div className="drawer-heading flex shrink-0 items-center justify-between px-6">
                <Drawer.Title className="text-dialog">Фильтры</Drawer.Title>
                <Drawer.Close
                  className={iconButton}
                  aria-label="Закрыть фильтры"
                >
                  <X
                    size={20}
                    aria-hidden="true"
                  />
                </Drawer.Close>
              </div>
              <FilterForm
                {...props}
                close={() => setOpen(false)}
              />
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </>
  );
}

export default function CatalogueFilters(props: Props) {
  const { filters } = props;
  return (
    <>
      <aside
        className={[
          "catalogue-sidebar sticky top-[calc(var(--header-height)+1rem)]",
          "max-h-[calc(100dvh-var(--header-height)-2rem)] min-w-0",
          "[scrollbar-width:thin] self-start overflow-y-auto",
          "rounded-card border border-border bg-surface",
          "px-4 pt-[11px] pb-4 shadow-search",
          "compact:hidden",
        ].join(" ")}
        aria-labelledby="catalogue-filters-title"
      >
        <FilterForm
          key={JSON.stringify(filters)}
          {...props}
        />
      </aside>
      <div
        className={`mobile-filter-controls hidden min-w-0 justify-between gap-2 compact:flex ${styles.mobileFilterControls}`}
      >
        <MobileFilters {...props} />
        {props.mobileSort}
      </div>
    </>
  );
}
