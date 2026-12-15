"use client";

import styles from "./FavoritesArchive.module.css";
import { iconButton, textLink } from "@/components/ui/actions";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, Package, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { requestApi } from "@/shared/api/client";
import { readOfferPage } from "@/features/offers/api/decoder";
import type { Offer } from "@/features/offers/model/offer";
import { archivedFavorites } from "@/lib/favorites";
import { pickupStatus } from "@/lib/pickup-status";
import { offerImageProps } from "@/lib/offer-images";
import {
  loadCataloguePosition,
  rememberOfferNavigation,
} from "@/lib/catalogue-scroll";

type Props = {
  favoriteIds: string[];
  now: number;
  hrefFor: (offer: Offer) => string;
  onRemove: (id: string) => void;
};

export default function FavoritesArchive({
  favoriteIds,
  now,
  hrefFor,
  onRemove,
}: Props) {
  const [resolved, setResolved] = useState<{
    key: string;
    offers: Offer[];
    error: boolean;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const [archivePage, setArchivePage] = useState(0);
  const [opened, setOpened] = useState(false);
  const lastPage = Math.max(0, Math.ceil(favoriteIds.length / 100) - 1);
  const page = Math.min(archivePage, lastPage);
  const batch = favoriteIds.slice(page * 100, (page + 1) * 100);
  const key = batch.join(",");
  useEffect(() => {
    if (!key) return;
    if (!opened) {
      // Returning from details needs the archived row before scroll restoration.
      const position = loadCataloguePosition(
        location.pathname + location.search,
      );
      if (!position || !key.split(",").includes(position.offerId)) return;
    }
    const controller = new AbortController();
    void requestApi(
      `/api/v2/offers?size=100&includeUnavailable=true&ids=${encodeURIComponent(key)}`,
      readOfferPage,
      { signal: controller.signal },
    ).then(
      (response) => {
        if (!controller.signal.aborted)
          setResolved({ key, offers: response.items, error: false });
      },
      () => {
        if (!controller.signal.aborted)
          setResolved({ key, offers: [], error: true });
      },
    );
    return () => controller.abort();
  }, [key, revision, opened]);
  useEffect(() => {
    if (!opened) return;
    function refresh() {
      if (document.visibilityState === "visible")
        setRevision((value) => value + 1);
    }
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [opened]);
  const entries =
    resolved?.key === key && !resolved.error
      ? archivedFavorites(resolved.offers, batch, now)
      : [];
  const summary = useRef<HTMLElement>(null);
  if (!favoriteIds.length && !opened) return null;

  function remove(id: string, button: HTMLButtonElement) {
    const row = button.closest("li");
    const neighbor = row?.nextElementSibling ?? row?.previousElementSibling;
    (
      neighbor?.querySelector<HTMLButtonElement>("button") ?? summary.current
    )?.focus();
    onRemove(id);
  }

  return (
    <details
      className={`favorites-archive mt-6 border-t border-border ${styles.favoritesArchive}`}
      onToggle={(event) => {
        setOpened(event.currentTarget.open);
      }}
    >
      <summary
        className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-3 py-2 text-body font-semibold"
        ref={summary}
      >
        <span>
          {"Архив избранного "}
          {opened && resolved?.key === key && !resolved.error && (
            <small className="ml-2 text-meta text-muted-readable">
              {entries.length}
            </small>
          )}
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
        />
      </summary>
      {key && resolved?.key !== key ? (
        <p role="status">Загружаем архив…</p>
      ) : resolved?.error ? (
        <p role="alert">
          {"Не удалось проверить архив. "}
          <button
            className={textLink}
            onClick={() => setRevision((value) => value + 1)}
          >
            Повторить
          </button>
        </p>
      ) : entries.length ? (
        <>
          <p className="demo-note text-label leading-(--leading-meta) text-muted-readable">
            Завершённые и недоступные предложения. Фильтры каталога к архиву не
            применяются.
          </p>
          <ul
            className={`archive-list m-0 list-none p-0 ${styles.archiveList}`}
          >
            {entries.map(({ id, offer }) => (
              <li
                className="flex items-center gap-3 border-t border-border py-3"
                key={id}
                id={`offer-${id}`}
              >
                {offer ? (
                  <Image
                    {...offerImageProps(offer.image)}
                    alt=""
                    width={72}
                    height={54}
                  />
                ) : (
                  <span
                    className={`archive-placeholder grid place-items-center bg-surface-subtle text-muted-readable ${styles.archivePlaceholder}`}
                  >
                    <Package
                      size={24}
                      aria-hidden="true"
                    />
                  </span>
                )}
                <div
                  className={`archive-copy min-w-0 flex-1 wrap-anywhere ${styles.archiveCopy}`}
                >
                  {offer ? (
                    <>
                      <Link
                        href={hrefFor(offer)}
                        onClick={(event) => rememberOfferNavigation(id, event)}
                      >
                        {offer.title}
                      </Link>
                      <p>
                        {offer.venue} · {pickupStatus(offer, now).label}
                      </p>
                    </>
                  ) : (
                    <>
                      <strong>Предложение недоступно</strong>
                      <p>Его больше нет в каталоге.</p>
                    </>
                  )}
                </div>
                <button
                  className={`${iconButton} archive-remove text-muted-readable`}
                  aria-label={`Удалить из избранного: ${offer?.title ?? "недоступное предложение"}`}
                  onClick={(event) => remove(id, event.currentTarget)}
                >
                  <Trash2
                    size={18}
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p
          className="demo-note text-label leading-(--leading-meta) text-muted-readable"
          role="status"
        >
          В архиве больше нет сохранённых предложений.
        </p>
      )}
      {favoriteIds.length > 100 && (
        <nav aria-label="Страницы архива">
          <button
            disabled={page === 0}
            onClick={() => setArchivePage(page - 1)}
          >
            Назад
          </button>
          <span>Группа {page + 1} (по 100 записей)</span>
          <button
            disabled={page === lastPage}
            onClick={() => setArchivePage(page + 1)}
          >
            Далее
          </button>
        </nav>
      )}
    </details>
  );
}
