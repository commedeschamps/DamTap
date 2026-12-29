"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarDays,
  Heart,
  LayoutGrid,
  LogOut,
  Settings,
} from "lucide-react";
import { useSession } from "@/features/auth/Session";
import { authPath } from "@/features/auth/model";
import { failure } from "@/features/auth/api";
import { buttonClass } from "@/components/ui/actions";
import { AccountSkeleton, panel } from "./ui";

const navigation = [
  { href: "/account", label: "Обзор", icon: LayoutGrid },
  { href: "/account/reservations", label: "Бронирования", icon: CalendarDays },
  { href: "/account/favorites", label: "Избранное", icon: Heart },
  { href: "/account/settings", label: "Настройки", icon: Settings },
];
export default function AccountLayout({
  children,
  partner,
}: {
  children: ReactNode;
  partner: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, unavailable, expired, refresh, logout } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!loading && !unavailable && !user && !busy)
      router.replace(
        authPath("login", pathname, expired ? "session" : undefined),
      );
  }, [user, loading, unavailable, busy, pathname, expired, router]);
  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await logout();
      router.replace("/offers");
      router.refresh();
    } catch (error) {
      setError(failure(error));
      setBusy(false);
    }
  }
  return (
    <main
      id="main"
      className="min-h-[65dvh] bg-home"
    >
      <div className="page-container grid items-start gap-6 py-10 lg:grid-cols-[232px_minmax(0,1fr)] phone:gap-6 phone:py-6">
        {unavailable ? (
          <section className="grid gap-4">
            <h1 className="text-page font-bold">Аккаунт недоступен</h1>
            <p role="alert">Не удалось проверить сессию. Попробуйте ещё раз.</p>
            <button
              className={buttonClass("outline")}
              onClick={() => void refresh().catch(() => undefined)}
            >
              Повторить
            </button>
          </section>
        ) : !user ? (
          <AccountSkeleton />
        ) : (
          <>
            <aside
              className={
                panel +
                " grid grid-cols-[minmax(0,1fr)_auto] lg:sticky lg:top-24 lg:block"
              }
              aria-label="Личный кабинет"
            >
              <div className="mb-4 flex items-center gap-3 lg:mb-6">
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-items-center rounded-pill bg-sage text-price font-bold text-primary-dark"
                >
                  {Array.from(user.firstName)[0]}
                </span>
                <div className="min-w-0">
                  <p className="text-title font-bold wrap-anywhere">
                    {user.firstName}
                  </p>
                  <p className="text-label text-muted-readable">
                    {partner ? "Партнёр" : "Покупатель"}
                  </p>
                </div>
              </div>
              <nav
                aria-label="Разделы аккаунта"
                className="col-span-2 row-start-2 grid gap-2 max-lg:grid-cols-4 phone:grid-cols-2"
              >
                {navigation.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={pathname === href ? "page" : undefined}
                    className="flex min-h-12 items-center gap-3 rounded-button px-3 py-2 text-label font-semibold hover:bg-surface-subtle aria-[current=page]:bg-sage aria-[current=page]:text-primary-dark"
                  >
                    <Icon
                      size={20}
                      aria-hidden="true"
                    />
                    {label}
                  </Link>
                ))}
              </nav>
              <div className="col-start-2 row-start-1 lg:mt-6 lg:border-t lg:border-border lg:pt-4">
                <button
                  className="flex min-h-control items-center gap-3 rounded-button px-3 text-label font-semibold hover:bg-surface-subtle"
                  disabled={busy}
                  onClick={() => void signOut()}
                >
                  <LogOut
                    size={20}
                    aria-hidden="true"
                  />
                  {busy ? "Выходим…" : "Выйти"}
                </button>
                {error && (
                  <p
                    role="alert"
                    className="text-label text-error"
                  >
                    {error}
                  </p>
                )}
              </div>
            </aside>
            <div
              className="min-w-0"
              key={user.id}
            >
              {children}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
