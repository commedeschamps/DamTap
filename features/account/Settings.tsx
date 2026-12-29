"use client";
import Link from "next/link";
import { toast } from "sonner";
import { useSession } from "@/features/auth/Session";
import useSearchHistory from "@/components/useSearchHistory";
import { buttonClass, textLink } from "@/components/ui/actions";

export default function Settings() {
  const { user } = useSession();
  const searches = useSearchHistory();
  return (
    <div className="grid gap-6">
      <h1 className="text-page font-extrabold tracking-tight">Настройки</h1>
      <div className="max-w-2xl divide-y divide-border">
        <section className="grid gap-3 pb-7">
          <h2 className="text-dialog font-bold">Личные данные</h2>
          <dl>
            <dt className="text-label text-muted-readable">Имя</dt>
            <dd className="mt-1 font-semibold">{user?.firstName}</dd>
          </dl>
          <p className="text-label text-muted-readable">
            Данные профиля предоставлены сервисом входа.
          </p>
        </section>
        <section className="grid gap-3 py-7">
          <h2 className="text-dialog font-bold">Уведомления</h2>
          <p className="text-label text-muted-readable">
            Статусы заказов и время самовывоза доступны в бронированиях.
            Настройка рассылок пока недоступна.
          </p>
        </section>
        <section className="grid justify-items-start gap-3 py-7">
          <h2 className="text-dialog font-bold">История поиска</h2>
          {searches.history.length ? (
            <>
              <ul className="flex flex-wrap gap-2">
                {searches.history.map((query) => (
                  <li key={query}>
                    <Link
                      className="inline-flex min-h-control items-center rounded-button bg-surface-subtle px-3 text-label hover:bg-sage"
                      href={"/offers?q=" + encodeURIComponent(query)}
                    >
                      {query}
                    </Link>
                  </li>
                ))}
              </ul>
              <button
                className={buttonClass("outline")}
                onClick={() => {
                  searches.clear();
                  toast.success("История поиска очищена");
                }}
              >
                Очистить историю поиска
              </button>
            </>
          ) : (
            <p
              role="status"
              className="text-label text-muted-readable"
            >
              История поиска пуста.
            </p>
          )}
        </section>
        <section className="grid justify-items-start gap-3 py-7">
          <h2 className="text-dialog font-bold">Безопасность аккаунта</h2>
          <p className="text-label text-muted-readable">
            Вход и восстановление доступа выполняются через сервис авторизации.
          </p>
          <Link
            href="/auth/forgot-password"
            className={textLink}
          >
            Восстановить доступ
          </Link>
        </section>
      </div>
    </div>
  );
}
