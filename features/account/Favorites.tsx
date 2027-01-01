"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import OfferImage from "@/components/OfferImage";
import OfferCard from "@/components/OfferCard";
import FavoritesArchive from "@/components/FavoritesArchive";
import { useCustomerData } from "@/features/customer/CustomerData";
import useFavorites from "@/features/favorites/useFavorites";
import type { Offer } from "@/features/offers/model/offer";
import { fetchCataloguePage } from "@/features/catalogue/api/fetchPage";
import { formatPrice } from "@/features/offers/model/price";
import { buttonClass, textLink } from "@/components/ui/actions";
import useAccountClock from "./useAccountClock";
import { AccountEmptyState, AccountLoadError, AccountSkeleton } from "./ui";

export default function Favorites({ preview = false }: { preview?: boolean }) {
  const [result, setResult] = useState<{
    key: string;
    offers: Offer[];
    error: boolean;
  }>();
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(0);
  const account = useCustomerData();
  const [ids, toggle] = useFavorites(result?.offers ?? []);
  const pageSize = 12;
  const pages = Math.max(1, Math.ceil(ids.length / pageSize));
  const pageIndex = Math.min(page, pages - 1);
  const key = (
    preview
      ? ids.slice(0, 100)
      : ids.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)
  ).join(",");
  const now = useAccountClock(
    result?.offers.flatMap((offer) => [offer.pickupStartsAt, offer.endsAt]) ??
      [],
  );
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      ids: key,
      size: preview ? "2" : String(pageSize),
    });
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
  }, [key, preview, revision]);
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
  const visible = preview ? offers.slice(0, 2) : offers;
  if (!account.profile && account.failed)
    return (
      <AccountLoadError retry={account.refresh}>
        Не удалось загрузить избранное.
      </AccountLoadError>
    );

  return (
    <section
      className="grid gap-4"
      aria-label="Избранные предложения"
    >
      {preview && (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 className="text-dialog leading-tight font-extrabold tracking-tight">
            Избранное
          </h2>
          {ids.length > 0 && (
            <Link
              className={textLink}
              href="/account/favorites"
            >
              Всё избранное{" "}
              <ArrowRight
                size={16}
                aria-hidden="true"
              />
            </Link>
          )}
        </div>
      )}
      {account.profile && account.failed && (
        <AccountLoadError retry={account.refresh}>
          Не удалось обновить избранное.
        </AccountLoadError>
      )}
      {!account.profile || !now || (key && result?.key !== key) ? (
        <AccountSkeleton />
      ) : (
        <>
          {result?.key === key && result.error && (
            <AccountLoadError retry={() => setRevision((value) => value + 1)}>
              Не удалось обновить избранное.
            </AccountLoadError>
          )}
          {visible.length > 0 && preview && (
            <ul className="grid min-w-0 divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              {visible.map((offer) => (
                <li
                  key={offer.id}
                  className="min-w-0 first:sm:pr-4 [&:nth-child(2)]:sm:pl-4"
                >
                  <Link
                    href={"/offers/" + encodeURIComponent(offer.id)}
                    className="group flex min-h-control items-center gap-3 py-4 hover:bg-cream"
                  >
                    <span
                      aria-hidden="true"
                      className="relative size-12 shrink-0 overflow-hidden rounded-small bg-surface-subtle sm:size-15"
                    >
                      <OfferImage
                        path={offer.image}
                        alt=""
                        fill
                        sizes="(min-width: 640px) 60px, 48px"
                      />
                    </span>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="font-bold wrap-anywhere group-hover:text-primary-dark">
                        {offer.title}
                      </span>
                      <span className="text-label wrap-anywhere text-muted-readable">
                        {offer.venue}
                      </span>
                    </span>
                    <span className="shrink-0 font-extrabold whitespace-nowrap tabular-nums">
                      {formatPrice(offer.price)}
                    </span>
                    <ChevronRight
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 text-primary"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {visible.length > 0 && !preview && (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
          )}
          {visible.length === 0 && !(result?.key === key && result.error) && (
            <AccountEmptyState
              nested={preview}
              kind="favorites"
              title={
                ids.length
                  ? pages > 1 && !preview
                    ? "На этой странице нет доступных предложений"
                    : "Пока нет доступных предложений"
                  : "Нет сохранённых предложений"
              }
              description={
                ids.length
                  ? "Завершённые и удалённые предложения доступны в архиве."
                  : "Нажмите на сердечко у блюда, чтобы сохранить его здесь."
              }
              action={preview ? null : undefined}
            />
          )}
          {!preview && pages > 1 && (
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
              <span className="text-label text-muted-readable">
                {pageIndex + 1} из {pages}
              </span>
              <button
                disabled={pageIndex + 1 >= pages}
                className={buttonClass("outline")}
                onClick={() => setPage(pageIndex + 1)}
              >
                Дальше
              </button>
            </nav>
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
