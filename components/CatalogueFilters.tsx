"use client";
import { Drawer } from "vaul";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PRICE_LIMIT, type CatalogueFilters } from "@/features/catalogue/model/filters";
import { DistrictFilterFields, PickupFilterFields, PriceFilterFields, NearbyFilterFields, type NearbyState } from "./CatalogueFilterFields";

import { priceDraft, readPriceDraft } from "@/features/catalogue/model/price-range";

type Props = {
  filters: CatalogueFilters; districts: string[]; bounds: { min: number; max: number } | null;
  activeCount: number; onChange: (value: Partial<CatalogueFilters>) => void; onReset: () => void;
  nearby: NearbyState;
  mobileSort: ReactNode;
};
type FormProps = Omit<Props, "mobileSort"> & { close?: () => void };

function FilterForm({ filters, districts, bounds, onChange, nearby, close }: FormProps) {
  const [draft, setDraft] = useState(filters);
  const [price, setPrice] = useState(() => priceDraft(filters));
  const values = readPriceDraft(price);
  const update = (value: Partial<CatalogueFilters>) => setDraft(previous => ({ ...previous, ...value }));
  const blocked = !!values.error || nearby.pending || (draft.nearby && !nearby.ready);
  function resetDraft() {
    setDraft({ ...filters, q: "", category: "all", min: 0, max: PRICE_LIMIT, district: "", now: false, soon: false, nearby: false, radius: 3, favorites: false, sort: "recommended" });
    setPrice({ lower: "", upper: "" });
  }
  return <form className="catalogue-filter-form" onSubmit={event => {
    event.preventDefault();
    if (blocked) return;
    onChange({ ...draft, min: values.min, max: values.max });
    if (!draft.nearby) nearby.clear();
    close?.();
  }}>
    <div className={close ? "drawer-body" : "sidebar-fields"}>
      <fieldset><legend>Цена</legend><PriceFilterFields draft={price} onChange={setPrice} bounds={bounds} /></fieldset>
      <fieldset><legend>Местоположение</legend>
        <DistrictFilterFields districts={districts} value={draft.district} onChange={district => update({ district })} />
        <NearbyFilterFields applied={filters.nearby} filters={draft} nearby={nearby} onChange={update} />
      </fieldset>
      <fieldset><legend>Самовывоз</legend><PickupFilterFields filters={draft} onChange={update} /></fieldset>
    </div>
    <div className={close ? "drawer-footer" : "sidebar-actions"}>
      {close && <button type="button" className="text-link" onClick={resetDraft}>Сбросить</button>}
      <button type="submit" className="button button-primary" disabled={blocked}>{close ? "Применить фильтры" : "Применить"}</button>
    </div>
  </form>;
}

function MobileFilters(props: Props) {
  const { filters, nearby, activeCount } = props;
  const [open, setOpen] = useState(false);
  return <Drawer.Root open={open} onOpenChange={value => {
    if (!value && !filters.nearby) nearby.clear();
    setOpen(value);
  }} handleOnly autoFocus disablePreventScroll={false} shouldScaleBackground={false}>
    <Drawer.Trigger className="catalogue-filter-button mobile-filter-trigger"><SlidersHorizontal size={18} aria-hidden="true" />Фильтры{activeCount > 0 && <span className="filter-count">{activeCount}</span>}</Drawer.Trigger>
    <Drawer.Portal><Drawer.Overlay className="filter-overlay" /><Drawer.Content className="filter-drawer vaul-filter-drawer" aria-describedby={undefined}>
      <div className="drawer-handle-area"><Drawer.Handle className="drawer-handle" aria-label="Потяните вниз, чтобы закрыть фильтры" /></div>
      <div className="drawer-heading"><Drawer.Title>Фильтры</Drawer.Title><Drawer.Close className="icon-button" aria-label="Закрыть фильтры"><X size={20} aria-hidden="true" /></Drawer.Close></div>
      <FilterForm {...props} close={() => setOpen(false)} />
    </Drawer.Content></Drawer.Portal>
  </Drawer.Root>;
}
export default function CatalogueFilters(props: Props) {
  const { filters, activeCount, onReset } = props;
  return <>
    <aside className="catalogue-sidebar" aria-labelledby="catalogue-filters-title">
      <div className="sidebar-heading"><h2 id="catalogue-filters-title">Фильтры</h2>{activeCount > 0 && <button className="text-link" onClick={onReset}><RotateCcw size={15} aria-hidden="true" />Сбросить</button>}</div>
      <FilterForm key={JSON.stringify(filters)} {...props} />
    </aside>
    <div className="mobile-filter-controls"><MobileFilters {...props} />{props.mobileSort}</div>
  </>;
}
