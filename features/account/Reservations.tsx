"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight, Store } from "lucide-react";
import Select from "@/components/ui/Select";
import { buttonClass, textLink } from "@/components/ui/actions";
import useReservations from "./useReservations";
import useOfferPhotos from "./useOfferPhotos";
import useAccountClock from "./useAccountClock";
import ReservationCard from "./ReservationCard";
import ReservationDetails from "./ReservationDetails";
import { isActive } from "./model";
import { AccountEmptyState, AccountSkeleton } from "./ui";

export default function Reservations() {
  const { items, loaded, error, reload, version } = useReservations();
  const photos = useOfferPhotos(items);
  const now = useAccountClock(
    items.flatMap((item) => [item.pickupStartsAt, item.endsAt]),
  );
  const search = useSearchParams();
  const requested = search.get("selected");
  const router = useRouter();
  useEffect(() => {
    if (requested && loaded)
      document.getElementById("reservation-details-title")?.focus();
  }, [requested, loaded]);
  function clearSelection() {
    if (requested) router.replace("/account/reservations", { scroll: false });
  }
  const [tab, setTab] = useState("active");
  const [venue, setVenue] = useState("");
  const active = items.filter((item) => isActive(item, now));
  const filtered = items
    .filter(
      (item) =>
        (tab === "active" ? isActive(item, now) : !isActive(item, now)) &&
        (!venue || item.venue === venue),
    )
    .sort((a, b) =>
      tab === "active"
        ? Date.parse(a.endsAt) - Date.parse(b.endsAt)
        : Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  const selected = items.find((item) => item.id === requested) ?? filtered[0];
  const venues = Array.from(new Set(items.map((item) => item.venue))).sort();
  return (
    <div className="grid gap-6">
      <h1 className="text-page font-extrabold tracking-tight">
        Мои бронирования
      </h1>
      {!loaded || !now ? (
        <AccountSkeleton />
      ) : (
        <>
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-3 text-label text-error"
            >
              Не удалось обновить бронирования.{" "}
              <button
                className={buttonClass("outline")}
                onClick={reload}
              >
                Повторить
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Статус бронирований"
              className="flex rounded-button border border-border"
            >
              {[
                { value: "active", label: `Активные (${active.length})` },
                { value: "history", label: "История" },
              ].map(({ value, label }) => (
                <button
                  key={value}
                  id={value + "-tab"}
                  role="tab"
                  aria-selected={tab === value}
                  aria-controls="reservation-list"
                  tabIndex={tab === value ? 0 : -1}
                  className="min-h-control rounded-button px-5 text-label font-semibold aria-selected:bg-sage"
                  onClick={() => {
                    setTab(value);
                    clearSelection();
                  }}
                  onKeyDown={(event) => {
                    if (
                      ["ArrowRight", "ArrowLeft", "Home", "End"].includes(
                        event.key,
                      )
                    ) {
                      event.preventDefault();
                      const next =
                        event.key === "Home"
                          ? "active"
                          : event.key === "End"
                            ? "history"
                            : tab === "active"
                              ? "history"
                              : "active";
                      setTab(next);
                      clearSelection();
                      document.getElementById(next + "-tab")?.focus();
                    }
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {venues.length > 1 && (
              <Select
                label="Заведение"
                value={venue}
                onValueChange={(value) => {
                  setVenue(value);
                  clearSelection();
                }}
                options={[
                  { value: "", label: "Все заведения" },
                  ...venues.map((value) => ({ value, label: value })),
                ]}
                icon={<Store size={18} />}
                className="max-w-64"
              />
            )}
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div
              role="tabpanel"
              id="reservation-list"
              aria-labelledby={tab + "-tab"}
              className={requested ? "max-xl:hidden" : ""}
            >
              {filtered.length ? (
                <ul className="grid gap-4">
                  {filtered.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={
                          "/account/reservations?selected=" +
                          encodeURIComponent(item.id)
                        }
                        scroll={false}
                        aria-current={
                          selected?.id === item.id ? "true" : undefined
                        }
                        className="block rounded-business border border-border bg-white/50 p-3 hover:border-primary aria-current:border-primary aria-current:ring-1 aria-current:ring-primary"
                      >
                        <ReservationCard
                          item={item}
                          photo={photos[item.offerId]}
                          now={now}
                        />
                        <span className="mt-2 flex items-center justify-end gap-1 text-label font-semibold text-primary">
                          Подробнее
                          <ChevronRight
                            size={16}
                            aria-hidden="true"
                          />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                !error && (
                  <AccountEmptyState
                    title={
                      tab === "active"
                        ? "Нет предстоящих самовывозов"
                        : "История пока пуста"
                    }
                    description={
                      venue
                        ? "В выбранном заведении нет таких бронирований."
                        : "Выберите что-нибудь вкусное — ваша бронь появится здесь."
                    }
                  />
                )
              )}
            </div>
            {selected && (
              <div
                className={
                  "min-w-0 xl:sticky xl:top-24 " +
                  (requested ? "" : "max-xl:hidden")
                }
              >
                <Link
                  className={
                    textLink + " mb-4 inline-flex items-center gap-2 xl:hidden"
                  }
                  href="/account/reservations"
                  scroll={false}
                >
                  <ArrowLeft size={18} />К списку бронирований
                </Link>
                <ReservationDetails
                  key={selected.id + selected.status + String(error) + version}
                  item={selected}
                  now={now}
                  stale={error}
                  reload={reload}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
