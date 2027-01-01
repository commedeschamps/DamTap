"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CalendarClock, CircleCheck, Store } from "lucide-react";

import { buttonClass, textLink } from "@/components/ui/actions";
import { useSession } from "@/features/auth/Session";
import { useCustomerData } from "@/features/customer/CustomerData";
import {
  broadcastCustomerChange,
  customerRequest,
} from "@/features/customer/api";
import {
  readInbox,
  readUnread,
  type Notice,
} from "@/features/customer/contract";
import useCustomerRead from "@/features/customer/useCustomerRead";
import { ApiError } from "@/shared/api/client";
import { reservationsPath } from "./model";
import { AccountHeading, AccountLoadError, AccountSkeleton } from "./ui";

const labels = {
  CONFIRMED: "Бронирование подтверждено",
  CANCELLED: "Бронирование отменено",
  PICKUP_REMINDER: "Напоминание о самовывозе",
  PICKED_UP: "Заказ получен",
  EXPIRED: "Срок выдачи истёк",
  NEW_OFFERS: "Новые предложения заведения",
} satisfies Record<Notice["type"], string>;

const noticeTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Almaty",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function destination(notice: Notice) {
  if (notice.type === "NEW_OFFERS" && notice.restaurantId)
    return "/restaurants/" + notice.restaurantId;
  if (notice.reservationId) {
    const tab =
      notice.type === "PICKUP_REMINDER" || notice.type === "CONFIRMED"
        ? "active"
        : "history";
    return reservationsPath(tab, notice.reservationId);
  }
}

export default function Notifications() {
  const { user, expire } = useSession();
  const { setUnread, unread: badge } = useCustomerData();
  const { data, failed, reload, setData } = useCustomerRead(
    "notifications",
    readInbox,
  );
  const [older, setOlder] = useState<ReturnType<typeof readInbox>[]>([]);
  const [changes, setChanges] = useState<{ id?: string; read: boolean }>();
  const [busy, setBusy] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [writeError, setWriteError] = useState(false);
  const active = useRef(false);
  const cursor = older.length
    ? older[older.length - 1].nextBefore
    : data?.nextBefore;
  const items = Array.from(
    new Map(
      [...(data?.items ?? []), ...older.flatMap((page) => page.items)].map(
        (notice) => [notice.id, notice],
      ),
    ).values(),
  );
  const unread = badge ?? data?.unread ?? 0;

  useEffect(() => {
    if (data) setUnread(data.unread);
  }, [data, setUnread]);

  async function more() {
    if (!user || !cursor || active.current) return;
    active.current = true;
    setBusy(true);
    setMoreError(false);
    try {
      const page = await customerRequest(
        user.id,
        "notifications?before=" + cursor,
        readInbox,
      );
      setOlder((previous) => [...previous, page]);
      setUnread(page.unread);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expire();
      else setMoreError(true);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  async function mark(id?: string, read = true) {
    const first = items[0];
    if (!user || !first || active.current) return;
    active.current = true;
    setBusy(true);
    setWriteError(false);
    setChanges({ id, read });
    try {
      const count = id
        ? await customerRequest(
            user.id,
            "notifications/" + id + "/read",
            readUnread,
            {
              body: { selected: read },
            },
          )
        : await customerRequest(user.id, "notifications/read-all", readUnread, {
            body: { through: first.id },
          });
      function update(page: ReturnType<typeof readInbox>) {
        return {
          ...page,
          unread: count,
          items: page.items.map((item) =>
            !id || item.id === id ? { ...item, read } : item,
          ),
        };
      }
      if (data) setData(update(data));
      setOlder((pages) => pages.map(update));
      setUnread(count);
      broadcastCustomerChange();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expire();
      else setWriteError(true);
    } finally {
      setChanges(undefined);
      active.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 sm:gap-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <AccountHeading title="Уведомления">
          {data && (
            <p
              role="status"
              className="text-label text-muted-readable"
            >
              Непрочитанных: {unread}
            </p>
          )}
        </AccountHeading>
        {items.length > 0 && (
          <button
            className={buttonClass("outline", "px-4")}
            disabled={busy || unread === 0}
            onClick={() => void mark()}
          >
            Прочитать все
          </button>
        )}
      </div>

      {failed && (
        <AccountLoadError retry={reload}>
          Не удалось загрузить уведомления.
        </AccountLoadError>
      )}
      {!data && !failed && <AccountSkeleton />}
      {writeError && (
        <p
          role="alert"
          className="text-label text-error"
        >
          Не удалось обновить статус. Попробуйте ещё раз.
        </p>
      )}
      {data && items.length === 0 && (
        <p className="border-y border-border py-7 text-muted-readable">
          Здесь появятся новости о бронированиях и заведениях, на которые вы
          подписаны.
        </p>
      )}
      {items.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {items.map((notice) => {
            const read =
              changes && (!changes.id || changes.id === notice.id)
                ? changes.read
                : notice.read;
            const href = destination(notice);
            const Icon =
              notice.type === "NEW_OFFERS"
                ? Store
                : notice.type === "PICKUP_REMINDER"
                  ? CalendarClock
                  : notice.type === "PICKED_UP"
                    ? CircleCheck
                    : Bell;
            const label = labels[notice.type];
            return (
              <li
                key={notice.id}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 py-4 sm:gap-4"
              >
                <span
                  className={
                    "grid size-10 place-items-center rounded-pill " +
                    (read
                      ? "bg-surface-subtle text-muted-readable"
                      : "bg-green-soft text-primary-dark")
                  }
                >
                  <Icon
                    size={19}
                    aria-hidden="true"
                  />
                </span>
                <div className="grid min-w-0 gap-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="font-extrabold">
                      {label}
                      {!read && (
                        <span className="sr-only">, непрочитанное</span>
                      )}
                    </p>
                    <time
                      dateTime={notice.createdAt}
                      className="text-caption text-muted-readable tabular-nums"
                    >
                      {noticeTime.format(new Date(notice.createdAt))}
                    </time>
                  </div>
                  <p className="text-label wrap-anywhere text-muted-readable">
                    {notice.title}
                  </p>
                  {notice.type === "PICKUP_REMINDER" &&
                    notice.pickupDeadline && (
                      <p className="text-label text-muted-readable">
                        Выдача до{" "}
                        <time dateTime={notice.pickupDeadline}>
                          {noticeTime.format(new Date(notice.pickupDeadline))}
                        </time>
                      </p>
                    )}
                  <div className="flex flex-wrap items-center gap-x-4">
                    {href && (
                      <Link
                        href={href}
                        className={textLink}
                        onClick={() => {
                          if (!read) void mark(notice.id);
                        }}
                      >
                        {notice.type === "NEW_OFFERS"
                          ? "Открыть заведение"
                          : "Открыть бронирование"}
                      </Link>
                    )}
                    <button
                      className="min-h-control text-left text-label text-muted-readable underline-offset-4 hover:underline"
                      disabled={busy}
                      aria-label={`${read ? "Отметить непрочитанным" : "Отметить прочитанным"}: ${label}, ${notice.title}`}
                      onClick={() => void mark(notice.id, !read)}
                    >
                      {read ? "Отметить непрочитанным" : "Отметить прочитанным"}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {moreError && (
        <p
          role="alert"
          className="text-label text-error"
        >
          Не удалось загрузить более ранние уведомления.
        </p>
      )}
      {cursor && (
        <button
          className={buttonClass("outline", "justify-self-start")}
          disabled={busy}
          onClick={() => void more()}
        >
          {moreError ? "Повторить" : "Загрузить более ранние"}
        </button>
      )}
    </div>
  );
}
