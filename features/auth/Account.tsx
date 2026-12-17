"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buttonClass, textLink } from "@/components/ui/actions";
import { ApiError } from "@/shared/api/client";
import ReservationItem from "./ReservationItem";
import useSearchHistory from "@/components/useSearchHistory";
import { useSession } from "./Session";
import { failure } from "./api";
import { reservationHistory } from "./reservation-api";
import { authPath } from "./model";
import { historyPageSize, lastHistoryPage } from "./reservation-input";

function History() {
  const { expire } = useSession();
  const [query, setQuery] = useState({ page: 0 });
  const [result, setResult] = useState<{
    query: typeof query;
    page: Awaited<ReturnType<typeof reservationHistory>> | null;
  }>();

  const current = result?.query === query ? result : null;
  const totalPages = Math.min(
    Math.ceil((result?.page?.totalElements ?? 0) / historyPageSize),
    lastHistoryPage + 1,
  );
  const reload = () => setQuery({ page: query.page });

  useEffect(() => {
    const controller = new AbortController();
    void reservationHistory(query.page, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) setResult({ query, page });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) expire();
        else setResult({ query, page: null });
      });
    return () => controller.abort();
  }, [query, expire]);

  return (
    <section
      aria-label="История бронирований"
      aria-busy={!current}
      className="grid w-full max-w-2xl gap-4"
    >
      {!current && <p role="status">Загружаем бронирования…</p>}
      {current && !current.page && (
        <div className="grid justify-items-start gap-2">
          <p role="alert">Не удалось загрузить бронирования.</p>
          <button
            className={buttonClass("outline")}
            type="button"
            onClick={reload}
          >
            Повторить
          </button>
        </div>
      )}
      {current?.page &&
        (current.page.items.length > 0 ? (
          <ul className="w-full">
            {current.page.items.map((item) => (
              <ReservationItem
                key={item.id}
                item={item}
                reload={reload}
              />
            ))}
          </ul>
        ) : (
          <p>
            {query.page === 0
              ? "У вас пока нет бронирований."
              : "На этой странице нет бронирований."}
          </p>
        ))}
      {(totalPages > 1 || query.page > 0) && (
        <nav
          aria-label="Страницы бронирований"
          className="flex flex-wrap items-center gap-3"
        >
          <button
            className={buttonClass("outline")}
            type="button"
            disabled={query.page === 0}
            onClick={() => setQuery({ page: query.page - 1 })}
          >
            Назад
          </button>
          <span
            aria-live="polite"
            className="text-label"
          >
            Страница {query.page + 1}
            {totalPages > 0 && " из " + totalPages}
          </span>
          <button
            className={buttonClass("outline")}
            type="button"
            disabled={!current?.page || query.page + 1 >= totalPages}
            onClick={() => setQuery({ page: query.page + 1 })}
          >
            Дальше
          </button>
        </nav>
      )}
    </section>
  );
}

export default function Account({ history = false }: { history?: boolean }) {
  const router = useRouter();
  const searches = useSearchHistory();
  const { user, loading, unavailable, expired, refresh, logout } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!unavailable && !loading && !user && !busy)
      router.replace(
        authPath(
          "login",
          history ? "/account/reservations" : "/account",
          expired ? "session" : undefined,
        ),
      );
  }, [user, loading, unavailable, expired, busy, router, history]);
  return (
    <main
      id="main"
      className="page-container grid justify-items-start gap-4 py-12 wrap-anywhere"
    >
      {unavailable ? (
        <>
          <h1 className="text-page font-bold">Аккаунт недоступен</h1>
          <p role="alert">
            Не удалось проверить сессию. Попробуйте ещё раз или вернитесь в
            каталог.
          </p>
          <button
            className={buttonClass()}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void refresh()
                .catch(() => undefined)
                .finally(() => setBusy(false));
            }}
          >
            {busy ? "Проверяем…" : "Повторить"}
          </button>
          <Link
            className={textLink}
            href="/offers"
          >
            Вернуться в каталог
          </Link>
        </>
      ) : user ? (
        <>
          <h1 className="text-page font-bold">
            {history ? "Мои бронирования" : user.firstName}
          </h1>
          {history && <History key={user.id} />}
          <Link
            className={textLink}
            href={history ? "/account" : "/account/reservations"}
          >
            {history ? "Профиль" : "Мои бронирования"}
          </Link>
          {!history && (
            <section
              id="settings"
              className="grid gap-2"
            >
              <h2 className="text-value font-bold">
                Настройки на этом устройстве
              </h2>
              <Link
                href="/offers?favorites=true"
                className={textLink}
              >
                Избранное в этом браузере
              </Link>
              {searches.history.length > 0 ? (
                <button
                  className={textLink}
                  onClick={searches.clear}
                >
                  Очистить историю поиска
                </button>
              ) : (
                <p
                  role="status"
                  className="text-label text-muted-readable"
                >
                  История поиска пуста.
                </p>
              )}
            </section>
          )}
          <button
            disabled={busy}
            className={buttonClass("outline")}
            onClick={() => {
              void signOut();
            }}
          >
            Выйти
          </button>
          {error && <p role="alert">{error}</p>}
        </>
      ) : (
        <p role="status">{busy ? "Выходим…" : "Проверяем сессию…"}</p>
      )}
    </main>
  );
  async function signOut() {
    setBusy(true);
    try {
      await logout();
      router.replace("/offers");
    } catch (err) {
      setError(failure(err));
      setBusy(false);
    }
  }
}
