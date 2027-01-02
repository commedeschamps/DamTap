"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import {
  Bell,
  CalendarDays,
  Heart,
  Settings,
  Store,
  UserRound,
} from "lucide-react";

import { useSession } from "@/features/auth/Session";
import { authPath } from "@/features/auth/model";
import { buttonClass } from "@/components/ui/actions";
import { AccountSkeleton } from "./ui";
import styles from "./AccountLayout.module.css";

const navigation = [
  { href: "/account", label: "Профиль", icon: UserRound },
  { href: "/account/reservations", label: "Бронирования", icon: CalendarDays },
  { href: "/account/favorites", label: "Избранное", icon: Heart },
  { href: "/account/following", label: "Мои заведения", icon: Store },
  { href: "/account/notifications", label: "Уведомления", icon: Bell },
  { href: "/account/settings", label: "Настройки", icon: Settings },
];

export default function AccountLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, unavailable, unavailableMessage, expired, refresh } =
    useSession();

  useEffect(() => {
    if (!loading && !unavailable && !user)
      router.replace(
        authPath("login", pathname, expired ? "session" : undefined),
      );
  }, [user, loading, unavailable, pathname, expired, router]);

  return (
    <main
      id="main"
      className="min-h-[58dvh] bg-white"
    >
      <div className={styles.shell + " page-container"}>
        {unavailable ? (
          <section className="col-span-full grid justify-items-start gap-4">
            <h1 className="text-page font-bold">Аккаунт недоступен</h1>
            <p role="alert">{unavailableMessage}</p>
            <button
              className={buttonClass("outline")}
              onClick={() => void refresh().catch(() => undefined)}
            >
              Повторить
            </button>
          </section>
        ) : !user ? (
          <div className="col-span-full">
            <AccountSkeleton />
          </div>
        ) : (
          <>
            <nav
              aria-label="Разделы аккаунта"
              className={styles.navigation}
            >
              {navigation.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  className={
                    styles.sectionLink +
                    " flex min-h-control items-center justify-center px-0.5 py-2 font-semibold"
                  }
                >
                  <Icon
                    size={18}
                    strokeWidth={1.65}
                    className="hidden shrink-0 lg:block"
                    aria-hidden="true"
                  />
                  {label}
                </Link>
              ))}
            </nav>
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
