"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, X } from "lucide-react";
import { buttonClass, iconButton } from "@/components/ui/actions";
import { inputField } from "@/components/ui/fields";
import { applyPartner } from "@/features/auth/api";
import { authPath } from "@/features/auth/model";
import { useSession } from "@/features/auth/Session";
import { ApiError } from "@/shared/api/client";
import overlay from "./ui/Overlay.module.css";
import styles from "./HomeExperience.module.css";

const fieldLabel = "grid gap-1.5 text-label font-bold";

export default function BusinessDialog({ children }: { children: ReactNode }) {
  const { enabled, user, expire } = useSession();
  const returnFocus = useRef<HTMLElement | null>(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{
    id: string;
    createdAt: string;
  } | null>(null);

  function reset() {
    setError("");
    setReceipt(null);
    setBusy(false);
    submitting.current = false;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = new FormData(event.currentTarget);
    const rawVenue = form.get("venue");
    const rawEmail = form.get("email");
    const venue = typeof rawVenue === "string" ? rawVenue.trim() : "";
    const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
    if (!venue || !email) {
      setError("Укажите название заведения и контактную почту.");
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError("");
    void applyPartner({ venue, email })
      .then((created) => {
        setReceipt(created);
      })
      .catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 401) {
          expire();
          setError("Сессия истекла. Войдите снова и повторите отправку.");
        } else if (
          cause instanceof ApiError &&
          cause.status < 500 &&
          typeof cause.problem?.detail === "string"
        ) {
          setError(cause.problem.detail);
        } else {
          setError("Не удалось отправить заявку. Попробуйте позже.");
        }
      })
      .finally(() => {
        submitting.current = false;
        setBusy(false);
      });
  }

  return (
    <Dialog.Root
      onOpenChange={(open) => {
        if (!open) reset();
      }}
    >
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={`filter-overlay ${overlay.filterOverlay}`} />
        <Dialog.Content
          className={`business-dialog ${styles.businessDialog}`}
          onCloseAutoFocus={(event) => {
            if (!returnFocus.current) return;
            event.preventDefault();
            returnFocus.current.focus();
            returnFocus.current = null;
          }}
        >
          <Dialog.Close
            className={`dialog-close ${styles.dialogClose} ${iconButton}`}
            aria-label="Закрыть окно"
          >
            <X size={20} />
          </Dialog.Close>
          <Dialog.Title>Подключение заведений</Dialog.Title>
          {!enabled ? (
            <>
              <Dialog.Description>
                Подача заявок на подключение доступна после включения входа в
                аккаунт.
              </Dialog.Description>
              <Dialog.Close asChild>
                <a
                  href="#how-title"
                  className={buttonClass()}
                  onClick={() => {
                    returnFocus.current = document.getElementById("how-title");
                  }}
                >
                  Как работает DamTap <ArrowRight size={16} />
                </a>
              </Dialog.Close>
            </>
          ) : !user ? (
            <>
              <Dialog.Description>
                Войдите в аккаунт DamTap, чтобы отправить заявку на подключение
                вашего заведения.
              </Dialog.Description>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href={authPath("login", "/#business")}
                  className={buttonClass()}
                >
                  Войти и подать заявку <ArrowRight size={16} />
                </Link>
                <Dialog.Close asChild>
                  <a
                    href="#how-title"
                    className={buttonClass("outline")}
                    onClick={() => {
                      returnFocus.current =
                        document.getElementById("how-title");
                    }}
                  >
                    Как работает DamTap
                  </a>
                </Dialog.Close>
              </div>
            </>
          ) : receipt ? (
            <div
              role="status"
              className="grid gap-4"
            >
              <Dialog.Description>
                Заявка отправлена. После одобрения администратором заведение
                появится в кабинете партнёра.
              </Dialog.Description>
              <div>
                <Link
                  href="/partner"
                  className={buttonClass()}
                >
                  Открыть кабинет партнёра <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          ) : (
            <form
              onSubmit={onSubmit}
              aria-busy={busy}
              className="grid gap-4"
            >
              <Dialog.Description>
                Укажите название заведения и подтверждённую почту вашего
                аккаунта DamTap.
              </Dialog.Description>
              <label className={fieldLabel}>
                Название заведения
                <input
                  name="venue"
                  type="text"
                  maxLength={100}
                  required
                  className={inputField + " w-full"}
                  placeholder="Например, Пекарня «Хлеб»"
                />
              </label>
              <label className={fieldLabel}>
                Контактная почта
                <input
                  name="email"
                  type="email"
                  maxLength={254}
                  required
                  className={inputField + " w-full"}
                  placeholder="name@example.kz"
                />
              </label>
              {error && (
                <p
                  role="alert"
                  className="text-label font-semibold text-error"
                >
                  {error}
                </p>
              )}
              <div>
                <button
                  type="submit"
                  disabled={busy}
                  className={buttonClass("primary", "disabled:opacity-60")}
                >
                  {busy ? "Отправляем…" : "Отправить заявку"}
                </button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
