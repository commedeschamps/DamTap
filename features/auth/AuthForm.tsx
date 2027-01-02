"use client";

import Link from "next/link";
import { CircleAlert, LockKeyhole } from "lucide-react";
import { useState, useRef, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/actions";
import { authPath, screens, type Mode } from "./model";
import { failure, start } from "./api";
import { useSession } from "./Session";

const link =
  "inline-flex min-h-control items-center font-bold text-primary underline underline-offset-4 hover:text-primary-dark";

export default function AuthForm({
  mode,
  returnTo = "/account",
  initialProblem = "",
}: {
  mode: Mode;
  returnTo?: string;
  initialProblem?: string;
}) {
  const { enabled } = useSession();
  const [problem, setProblem] = useState(initialProblem);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const login = mode === "login";
  const register = mode === "register";

  function go(next: Mode, label: string) {
    return (
      <Link
        className={link}
        href={authPath(next, returnTo)}
      >
        {label}
      </Link>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setProblem("");
    try {
      const url = await start(register ? "register" : "login", returnTo);
      window.location.assign(url);
    } catch (error) {
      setProblem(failure(error));
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <form
      method="post"
      onSubmit={(event) => void submit(event)}
      aria-busy={busy}
      className="grid min-w-0 gap-4 text-label leading-(--leading-ui)"
    >
      {!enabled && (
        <div className="grid gap-1 rounded-button bg-surface-subtle px-4 py-3 text-primary-dark">
          <p className="font-bold">Вход не включён для этого сайта</p>
          <Link
            className={link + " justify-self-start"}
            href="/offers"
          >
            Смотреть предложения без входа
          </Link>
        </div>
      )}
      {problem && (
        <p
          role="alert"
          className={[
            "flex items-start gap-2 rounded-button border border-error/20",
            "bg-error/5 px-3 py-2.5 text-error",
          ].join(" ")}
        >
          <CircleAlert
            aria-hidden
            size={17}
            className="mt-0.5 shrink-0"
          />
          {problem}
        </p>
      )}
      <div className="grid gap-2.5">
        <button
          type="submit"
          disabled={busy || !enabled}
          className={buttonClass(
            "primary",
            "min-h-13 w-full whitespace-normal disabled:bg-disabled disabled:text-muted-readable disabled:opacity-100",
          )}
        >
          {busy ? "Переходим…" : screens[mode][2]}
        </button>
        {enabled && (login || register) && (
          <p className="flex items-start gap-2 text-meta text-muted-readable">
            <LockKeyhole
              aria-hidden
              size={15}
              className="mt-0.5 shrink-0"
            />
            Данные вводятся на защищённой странице сервиса входа.
          </p>
        )}
      </div>
      <div className="grid justify-items-start border-t border-border pt-2 text-muted-readable">
        <div className="flex flex-wrap items-center gap-x-1">
          {login ? "Нет аккаунта?" : register ? "Уже есть аккаунт?" : ""}
          {login
            ? go("register", "Создать аккаунт")
            : go("login", register ? "Войти" : "Вернуться ко входу")}
        </div>
        {login && go("forgot-password", "Забыли пароль?")}
      </div>
    </form>
  );
}
