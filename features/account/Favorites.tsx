"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import OfferCard from "@/components/OfferCard";
import FavoritesArchive from "@/components/FavoritesArchive";
import useFavorites from "@/features/favorites/useFavorites";
import type { Offer } from "@/features/offers/model/offer";
import { fetchCataloguePage } from "@/features/catalogue/api/fetchPage";
import { buttonClass, textLink } from "@/components/ui/actions";
import useAccountClock from "./useAccountClock";
import { AccountEmptyState, AccountSkeleton } from "./ui";

export default function Favorites({ preview = false }: { preview?: boolean }) {
  const [result, setResult] = useState<{
    key: string;
    offers: Offer[];
    error: boolean;
  }>();
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(0);
  const [ids, toggle] = useFavorites(result?.offers ?? []);
  const key = ids.slice(0, 100).join(",");
  const now = useAccountClock(
    result?.offers.flatMap((offer) => [offer.pickupStartsAt, offer.endsAt]) ??
      [],
  );
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ ids: key, size: "100" });
    void fetchCataloguePage(params.toString(), controller.signal, null)
      .then((response) => {
        if (!controller.signal.aborted)
          setResult({ key, offers: response.items, error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            key,
            offers: previous?.key === key ? previous.offers : [],
            error: true,
          }));
      });
    return () => controller.abort();
  }, [key, revision]);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible")
        setRevision((value) => value + 1);
    };
    const timer = setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const offers =
    result?.key === key
      ? result.offers.filter(
          (offer) =>
            Date.parse(offer.endsAt) > now &&
            offer.quantityLeft > 0 &&
            ids.includes(offer.id),
        )
      : [];
  const pageIndex = Math.min(
    page,
    Math.max(0, Math.ceil(offers.length / 12) - 1),
  );
  const visible = preview
    ? offers.slice(0, 2)
    : offers.slice(pageIndex * 12, pageIndex * 12 + 12);
  return (
    <section
      className="grid gap-4"
      aria-label="Избранные предложения"
    >
      {preview && (
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-dialog font-bold">Избранное</h2>
          <Link
            className={textLink + " text-label"}
            href="/account/favorites"
          >
            Все избранные
          </Link>
        </div>
      )}
      {!now || (key && result?.key !== key) ? (
        <AccountSkeleton />
      ) : (
        <>
          {result?.key === key && result.error && (
            <p
              role="alert"
              className="text-label text-error"
            >
              Не удалось обновить избранное.{" "}
              <button
                className={textLink}
                onClick={() => setRevision((value) => value + 1)}
              >
                Повторить
              </button>
            </p>
          )}
          {visible.length > 0 ? (
            <div className="grid grid-cols-2 gap-5 single-column:grid-cols-1">
              {visible.map((offer) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  referenceNow={now}
                  favorite
                  onFavorite={() => toggle(offer.id)}
                />
              ))}
            </div>
          ) : (
            !(result?.key === key && result.error) && (
              <AccountEmptyState
                title={
                  ids.length
                    ? "Сохранённые предложения закончились"
                    : "Сохраните то, что понравилось"
                }
                description={
                  ids.length
                    ? "Завершённые и удалённые предложения доступны в архиве избранного."
                    : "Нажмите на сердечко у предложения, чтобы вернуться к нему позже."
                }
              />
            )
          )}
          {!preview && offers.length > 12 && (
            <nav
              aria-label="Страницы избранного"
              className="flex items-center gap-3"
            >
              <button
                disabled={pageIndex === 0}
                className={buttonClass("outline")}
                onClick={() => setPage(pageIndex - 1)}
              >
                Назад
              </button>
              <span>{pageIndex + 1}</span>
              <button
                disabled={(pageIndex + 1) * 12 >= offers.length}
                className={buttonClass("outline")}
                onClick={() => setPage(pageIndex + 1)}
              >
                Дальше
              </button>
            </nav>
          )}
          {!preview && ids.length > 100 && (
            <p className="text-label text-muted-readable">
              Показаны первые 100 сохранённых предложений. Остальные сохранены и
              доступны в каталоге и архиве.
            </p>
          )}
          {!preview && (
            <FavoritesArchive
              favoriteIds={ids}
              now={now}
              hrefFor={(offer) => "/offers/" + encodeURIComponent(offer.id)}
              onRemove={toggle}
            />
          )}
        </>
      )}
    </section>
  );
}
