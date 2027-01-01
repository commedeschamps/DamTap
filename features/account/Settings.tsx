"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/features/auth/Session";
import { failure } from "@/features/auth/api";
import useSearchHistory from "@/components/useSearchHistory";
import { buttonClass, textLink } from "@/components/ui/actions";
import { AccountHeading } from "./ui";
import CustomerPreferences from "./CustomerPreferences";

function SettingSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid min-w-0 items-start gap-3 py-6 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6 sm:py-7">
      <div className="grid gap-1">
        <h2 className="text-title font-extrabold tracking-tight">{title}</h2>
        {description && (
          <p className="text-label text-muted-readable">{description}</p>
        )}
      </div>
      <div className="grid min-w-0 justify-items-start gap-3">{children}</div>
    </section>
  );
}

export default function Settings() {
  const { user, logout } = useSession();
  const searches = useSearchHistory();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await logout();
      window.location.replace("/offers");
    } catch (error) {
      setError(failure(error));
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 sm:gap-8">
      <AccountHeading title="Настройки" />
      <div className="divide-y divide-border border-y border-border">
        <SettingSection title="Личные данные">
          <dl>
            <dt className="text-label text-muted-readable">Имя</dt>
            <dd className="mt-0.5 font-bold wrap-anywhere">
              {user?.firstName}
            </dd>
          </dl>
        </SettingSection>

        <SettingSection title="Предпочтения">
          <CustomerPreferences />
        </SettingSection>

        <SettingSection title="Вход и доступ">
          <Link
            href="/auth/forgot-password"
            className={textLink}
          >
            Восстановить доступ{" "}
            <ArrowUpRight
              size={16}
              aria-hidden="true"
            />
          </Link>
        </SettingSection>

        <SettingSection
          title="История поиска"
          description="Запросы хранятся в этом браузере."
        >
          {searches.history.length ? (
            <>
              <ul className="grid w-full min-w-0 divide-y divide-border">
                {searches.history.map((query) => (
                  <li
                    key={query}
                    className="min-w-0"
                  >
                    <Link
                      className={
                        textLink +
                        " flex w-full justify-between whitespace-normal"
                      }
                      href={"/offers?q=" + encodeURIComponent(query)}
                    >
                      <span className="min-w-0 wrap-anywhere">{query}</span>
                      <ArrowUpRight
                        size={15}
                        className="shrink-0"
                        aria-hidden="true"
                      />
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
        </SettingSection>
      </div>

      <div className="grid justify-items-start gap-2">
        <button
          className={buttonClass("outline")}
          disabled={busy}
          onClick={() => void signOut()}
        >
          {busy ? "Выходим…" : "Выйти из аккаунта"}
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
    </div>
  );
}
