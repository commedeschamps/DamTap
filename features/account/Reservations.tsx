"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import Select from "@/components/ui/Select";
import { buttonClass, textLink } from "@/components/ui/actions";
import useReservations from "./useReservations";
import useOfferPhotos from "./useOfferPhotos";
import useAccountClock from "./useAccountClock";
import ReservationRow, { ReservationColumnLabels } from "./ReservationRow";
import ReservationDetails from "./ReservationDetails";
import { isActive, reservationsPath, type ReservationTab } from "./model";
import {
  AccountEmptyState,
  AccountHeading,
  AccountLoadError,
  AccountSkeleton,
} from "./ui";

const pageSize = 8;
const listTabs = ["active", "history"] as const;

export default function Reservations() {
  const { items, loaded, error, reload, version } = useReservations();
  const now = useAccountClock(
    items.flatMap((item) => [item.pickupStartsAt, item.endsAt]),
  );
  const search = useSearchParams();
  const requested = search.get("selected");
  const currentTab = search.get("tab") === "history" ? "history" : "active";
  const router = useRouter();
  const [venue, setVenue] = useState("");
  const requestedPage = Number(search.get("page"));
  const pageIndex = Number.isSafeInteger(requestedPage)
    ? Math.max(0, requestedPage - 1)
    : 0;
  const returnFocus = useRef<string | null>(null);
  const selected = items.find((item) => item.id === requested);
  const selectedId = selected?.id;
  const isReady = loaded && Boolean(now);
  const active = items.filter((item) => isActive(item, now));
  const filtered = (
    currentTab === "active"
      ? active
      : items.filter((item) => !isActive(item, now))
  )
    .filter((item) => !venue || item.venue === venue)
    .sort((a, b) =>
      currentTab === "active"
        ? Date.parse(a.endsAt) - Date.parse(b.endsAt)
        : Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  const venues = Array.from(new Set(items.map((item) => item.venue))).sort();
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const selectionIndex = filtered.findIndex((item) => item.id === selectedId);
  const selectedInline = selectionIndex !== -1;
  const page = selectedInline
    ? Math.floor(selectionIndex / pageSize)
    : Math.min(pageIndex, pages - 1);
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const photos = useOfferPhotos(visible);
  const listHref = reservationsPath(currentTab, undefined, page);

  useEffect(() => {
    if (!isReady) return;
    if (selectedId) {
      returnFocus.current = selectedId;
      document.getElementById("reservation-details-title")?.focus();
    } else if (returnFocus.current) {
      const target =
        document.getElementById("reservation-" + returnFocus.current) ??
        document.getElementById(currentTab + "-tab");
      target?.focus();
      returnFocus.current = null;
    }
  }, [selectedId, selectedInline, currentTab, isReady]);

  function selectTab(tab: ReservationTab) {
    returnFocus.current = null;
    router.replace(reservationsPath(tab), { scroll: false });
  }

  function selectVenue(value: string) {
    returnFocus.current = null;
    setVenue(value);
    if (requested || pageIndex)
      router.replace(reservationsPath(currentTab), { scroll: false });
  }

  function selectPage(next: number) {
    returnFocus.current = null;
    router.replace(reservationsPath(currentTab, undefined, next), {
      scroll: false,
    });
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (
      key !== "Home" &&
      key !== "End" &&
      key !== "ArrowLeft" &&
      key !== "ArrowRight"
    )
      return;

    event.preventDefault();
    const next =
      key === "Home"
        ? "active"
        : key === "End"
          ? "history"
          : currentTab === "active"
            ? "history"
            : "active";
    selectTab(next);
    document.getElementById(next + "-tab")?.focus();
  }

  const details = selected && (
    <ReservationDetails
      key={selected.id + selected.status + String(error) + version}
      item={selected}
      now={now}
      stale={error}
      reload={reload}
      closeHref={listHref}
      showTitle={!selectedInline}
    />
  );

  return (
    <div className="grid gap-6 sm:gap-8">
      <AccountHeading title="Бронирования" />
      {!isReady ? (
        <AccountSkeleton />
      ) : (
        <div className="grid gap-4">
          {error && (
            <AccountLoadError retry={reload}>
              Не удалось обновить бронирования.
            </AccountLoadError>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border">
            <div
              role="tablist"
              aria-label="Статус бронирований"
              className="flex min-w-0 gap-5"
            >
              {listTabs.map((tab) => (
                <button
                  key={tab}
                  id={tab + "-tab"}
                  role="tab"
                  aria-selected={currentTab === tab}
                  aria-controls="reservation-list"
                  tabIndex={currentTab === tab ? 0 : -1}
                  className="min-h-control border-b-2 border-transparent py-2 text-label font-bold text-muted-readable hover:text-primary aria-selected:border-primary aria-selected:text-primary-dark"
                  onClick={() => selectTab(tab)}
                  onKeyDown={handleTabKey}
                >
                  {tab === "active" ? `Активные (${active.length})` : "История"}
                </button>
              ))}
            </div>
            {venues.length > 1 && (
              <Select
                label="Заведение"
                value={venue}
                onValueChange={selectVenue}
                options={[
                  { value: "", label: "Все заведения" },
                  ...venues.map((value) => ({ value, label: value })),
                ]}
                className="my-1 max-w-full sm:max-w-58"
              />
            )}
          </div>
          {requested && !selected && !error && (
            <p
              role="status"
              className="text-label text-muted-readable"
            >
              Бронирование не найдено.
            </p>
          )}
          {!selectedInline && details}
          <div
            role="tabpanel"
            id="reservation-list"
            aria-labelledby={currentTab + "-tab"}
          >
            {visible.length ? (
              <div>
                <ReservationColumnLabels />
                <ul className="divide-y divide-border border-y border-border">
                  {visible.map((item) => (
                    <li key={item.id}>
                      <ReservationRow
                        item={item}
                        photo={photos[item.offerId]}
                        now={now}
                        href={
                          item.id === selectedId
                            ? listHref
                            : reservationsPath(currentTab, item.id, page)
                        }
                        expanded={item.id === selectedId}
                      />
                      {item.id === selectedId && details}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              !error && (
                <AccountEmptyState
                  title={
                    currentTab === "active"
                      ? "Нет предстоящих самовывозов"
                      : "История пока пуста"
                  }
                  description={
                    venue
                      ? "В этом заведении нет бронирований с таким статусом."
                      : "Забронируйте блюдо в каталоге, чтобы забрать его в часы выдачи."
                  }
                  action={
                    venue ? (
                      <button
                        className={textLink}
                        onClick={() => selectVenue("")}
                      >
                        Показать все заведения
                      </button>
                    ) : undefined
                  }
                />
              )
            )}
            {pages > 1 && (
              <nav
                aria-label="Страницы бронирований"
                className="mt-5 flex items-center justify-between gap-2"
              >
                <button
                  className={buttonClass("outline", "px-3")}
                  disabled={page === 0}
                  onClick={() => selectPage(page - 1)}
                >
                  <ChevronLeft
                    size={16}
                    aria-hidden="true"
                  />{" "}
                  Назад
                </button>
                <span
                  aria-live="polite"
                  className="text-label text-muted-readable"
                >
                  {page + 1} из {pages}
                </span>
                <button
                  className={buttonClass("outline", "px-3")}
                  disabled={page + 1 >= pages}
                  onClick={() => selectPage(page + 1)}
                >
                  Дальше{" "}
                  <ChevronRight
                    size={16}
                    aria-hidden="true"
                  />
                </button>
              </nav>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
