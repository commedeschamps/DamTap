"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronDown, Package, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Offer } from "@/data/offers";
import { archivedFavorites } from "@/lib/favorites";
import { pickupStatus } from "@/lib/pickup-status";
import { offerImageProps } from "@/lib/offer-images";
import { rememberOfferNavigation } from "@/lib/catalogue-scroll";

type Props = { offers: Offer[]; favoriteIds: string[]; now: number; hrefFor: (offer: Offer) => string; onRemove: (id: string) => void };

export default function FavoritesArchive({ offers, favoriteIds, now, hrefFor, onRemove }: Props) {
  const entries = archivedFavorites(offers, favoriteIds, now);
  const [opened, setOpened] = useState(false);
  const summary = useRef<HTMLElement>(null);
  if (!entries.length && !opened) return null;

  function remove(id: string, button: HTMLButtonElement) {
    const row = button.closest("li");
    const neighbor = row?.nextElementSibling ?? row?.previousElementSibling;
    (neighbor?.querySelector<HTMLButtonElement>("button") ?? summary.current)?.focus();
    onRemove(id);
  }

  return <details className="favorites-archive" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
    <summary ref={summary}><span>Архив избранного <small>{entries.length}</small></span><ChevronDown size={18} aria-hidden="true" /></summary>
    {entries.length ? <>
      <p className="demo-note">Завершённые и недоступные предложения. Фильтры каталога к архиву не применяются.</p>
      <ul className="archive-list">{entries.map(({ id, offer }) => <li key={id} id={`offer-${id}`}>
        {offer ? <Image {...offerImageProps(offer.image)} alt="" width={72} height={54} /> : <span className="archive-placeholder"><Package size={24} aria-hidden="true" /></span>}
        <div className="archive-copy">{offer ? <><Link href={hrefFor(offer)} onClick={event => rememberOfferNavigation(id, event)}>{offer.title}</Link><p>{offer.venue} · {pickupStatus(offer, now).label}</p></> : <><strong>Предложение недоступно</strong><p>Его больше нет в каталоге.</p></>}</div>
        <button className="icon-button archive-remove" aria-label={`Удалить из избранного: ${offer?.title ?? "недоступное предложение"}`} onClick={event => remove(id, event.currentTarget)}><Trash2 size={18} aria-hidden="true" /></button>
      </li>)}</ul>
    </> : <p className="demo-note" role="status">В архиве больше нет сохранённых предложений.</p>}
  </details>;
}
