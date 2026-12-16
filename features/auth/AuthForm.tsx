"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useRef, useEffect, type FormEvent } from "react";
import {
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  UserRound,
  KeyRound,
} from "lucide-react";
import { buttonClass, iconButton } from "@/components/ui/actions";
import { inputField } from "@/components/ui/fields";
import { fields, screens, validate, type Field, type Mode } from "./model";
import { failure, payload } from "./api";
import { useSession } from "./Session";

const labels = {
  firstName: ["Имя", "Как вас зовут?", UserRound, "given-name"],
  email: ["Электронная почта", "name@example.com", Mail, "email"],
  password: ["Пароль", "Введите пароль", LockKeyhole, "current-password"],
  code: ["Код из письма", "Введите код", KeyRound, "one-time-code"],
} as const;
const link =
  "inline-flex min-h-control items-center font-bold text-primary underline underline-offset-4 hover:text-primary-dark";
const notices = {
  register: "Проверьте почту и подтвердите адрес перед входом.",
  "forgot-password":
    "Если аккаунт существует, письмо с инструкциями придёт на указанную почту.",
  "reset-password": "Пароль изменён. Войдите с новым паролем.",
  "verify-email": "Почта подтверждена. Теперь можно войти.",
};

export default function AuthForm({
  mode,
  switchMode,
}: {
  mode: Mode;
  switchMode?: (next: Mode) => void;
}) {
  const router = useRouter();
  const { enabled, refresh } = useSession();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<ReturnType<typeof validate>>({});
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const login = mode === "login";
  const register = mode === "register";
  function go(next: Mode, label: string) {
    return switchMode ? (
      <button
        className={link}
        type="button"
        disabled={busy}
        onClick={() => switchMode(next)}
      >
        {label}
      </button>
    ) : (
      <Link
        className={link}
        href={"/auth/" + next}
      >
        {label}
      </Link>
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const issues = validate(mode, data);
    setErrors(issues);
    setProblem("");
    const invalid = fields[mode].find((key) => issues[key]);
    if (invalid) {
      form.querySelector<HTMLInputElement>('[name="' + invalid + '"]')?.focus();
      return;
    }
    if (!enabled) {
      setProblem(failure(null));
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      await payload(mode, data);
      if (login) {
        if (!(await refresh())) throw new Error();
        if (mounted.current && !switchMode) {
          const history =
            new URLSearchParams(location.search).get("next") === "reservations";
          router.replace(history ? "/account/reservations" : "/account");
        }
      } else {
        form.reset();
        setNotice(notices[mode]);
      }
    } catch (error) {
      setProblem(failure(error, mode));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  if (notice)
    return (
      <div className="grid gap-3">
        <p role="status">{notice}</p>
        {go(
          register
            ? "verify-email"
            : mode === "forgot-password"
              ? "reset-password"
              : "login",
          register
            ? "Подтвердить почту"
            : mode === "forgot-password"
              ? "Ввести код"
              : "Войти",
        )}
      </div>
    );
  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
      aria-busy={busy}
      className="grid min-w-0 gap-3 text-label leading-(--leading-ui)"
    >
      {!enabled && (
        <p className="rounded-small bg-surface-subtle px-3 py-2 text-meta text-primary-dark">
          Сервис аккаунтов недоступен.{" "}
          {switchMode ? (
            "Закройте окно, чтобы продолжить без входа."
          ) : (
            <Link
              className="font-bold underline underline-offset-4"
              href="/offers"
            >
              Смотреть предложения без входа
            </Link>
          )}
        </p>
      )}
      {(login || register) && (
        <>
          <button
            type="button"
            disabled
            className={[
              "flex min-h-12 items-center justify-center gap-2",
              "rounded-button border border-control-border bg-white",
              "px-2 font-semibold text-muted-readable",
              "disabled:opacity-100",
            ].join(" ")}
          >
            Продолжить с Google{" "}
            <span className="rounded-small bg-surface-subtle px-2 py-1 text-caption font-medium">
              Недоступно
            </span>
          </button>
          <div
            className={[
              "flex items-center gap-4",
              "text-meta text-muted-readable",
              "before:h-px before:flex-1 before:bg-border",
              "after:h-px after:flex-1 after:bg-border",
            ].join(" ")}
          >
            или по почте
          </div>
        </>
      )}
      {fields[mode].map((key: Field) => {
        const [label, placeholder, Icon, autocomplete] = labels[key];
        const password = key === "password";
        const fieldId = id + key;
        return (
          <div
            key={key}
            className="grid min-w-0 gap-1.5"
          >
            <label
              htmlFor={fieldId}
              className="font-bold"
            >
              {mode === "reset-password" && password ? "Новый пароль" : label}
            </label>
            <div className="relative flex items-center">
              <Icon
                aria-hidden
                className="pointer-events-none absolute left-3.5 text-primary-dark"
                size={19}
              />
              <input
                className={
                  inputField +
                  " h-12 w-full ps-11 text-body" +
                  (password ? "pe-12" : "")
                }
                id={fieldId}
                name={key}
                required
                disabled={!enabled}
                readOnly={busy}
                autoComplete={
                  password && !login ? "new-password" : autocomplete
                }
                type={
                  password && !visible
                    ? "password"
                    : key === "email"
                      ? "email"
                      : "text"
                }
                placeholder={
                  password && !login ? "Придумайте пароль" : placeholder
                }
                aria-invalid={!!errors[key]}
                aria-describedby={
                  errors[key]
                    ? fieldId + "-error"
                    : password && !login
                      ? fieldId + "-hint"
                      : undefined
                }
                onChange={() => {
                  if (errors[key]) setErrors({ ...errors, [key]: undefined });
                  setProblem("");
                }}
              />
              {password && (
                <button
                  className={iconButton + " absolute right-1 text-primary-dark"}
                  aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
                  type="button"
                  disabled={!enabled}
                  aria-controls={fieldId}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              )}
            </div>
            {errors[key] && (
              <p
                role="alert"
                className="text-meta text-error"
                id={fieldId + "-error"}
              >
                {errors[key]}
              </p>
            )}
            {password && !login && (
              <p
                className="text-meta text-muted-readable"
                id={fieldId + "-hint"}
              >
                Используйте уникальный пароль для DamTap.
              </p>
            )}
          </div>
        );
      })}
      {login && (
        <div className="-my-1 justify-self-end">
          {go("forgot-password", "Забыли пароль?")}
        </div>
      )}
      {problem && (
        <p
          role="alert"
          className="text-error"
        >
          {problem}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || !enabled}
        className={buttonClass(
          "primary",
          "min-h-12 w-full disabled:bg-disabled disabled:text-muted-readable disabled:opacity-100",
        )}
      >
        {busy ? "Подождите…" : screens[mode][2]}
      </button>
      <div className="flex flex-wrap items-center justify-center gap-x-1 text-muted-readable">
        {login ? "Нет аккаунта?" : register ? "Уже есть аккаунт?" : ""}
        {login
          ? go("register", "Создать аккаунт")
          : go("login", register ? "Войти" : "Вернуться ко входу")}
      </div>
    </form>
  );
}
