"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buttonClass, textLink } from "@/components/ui/actions";
import { requestApi } from "@/shared/api/client";
import { readReservation, type Reservation } from "@/lib/api";
import ReservationItem from "./ReservationItem";
import useSearchHistory from "@/components/useSearchHistory";
import { useSession } from "./Session";
import { failure } from "./api";

function History() {
  const [items, setItems] = useState<Reservation[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void requestApi(
      "/api/reservations",
      (data) => {
        if (!Array.isArray(data)) throw new Error();
        return data.map(readReservation);
      },
      { signal: controller.signal },
    )
      .then(setItems)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, []);
  if (error)
    return (
      <p role="alert">Не удалось загрузить бронирования. Обновите страницу.</p>
    );
  if (!items) return <p role="status">Загружаем бронирования…</p>;
  return items.length ? (
    <ul className="w-full max-w-2xl">
      {items.map((item) => (
        <ReservationItem
          key={item.id}
          item={item}
        />
      ))}
    </ul>
  ) : (
    <p>У вас пока нет бронирований.</p>
  );
}

export default function Account({ history = false }: { history?: boolean }) {
  const router = useRouter();
  const searches = useSearchHistory();
  const { user, loading, unavailable, refresh, logout } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!unavailable && !loading && !user && !busy)
      router.replace(history ? "/auth/login?next=reservations" : "/auth/login");
  }, [user, loading, unavailable, busy, router, history]);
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
