"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  type FormEvent,
  type ReactNode,
} from "react";
import { buttonClass } from "@/components/ui/actions";
import { authPath } from "@/features/auth/model";
import { mutate, type Mutation } from "./actions";

export default function MutationForm({
  target,
  label,
  children,
  secondary = false,
}: {
  target: Mutation;
  label: string;
  children?: ReactNode;
  secondary?: boolean;
}) {
  const [result, dispatch, pending] = useActionState(
    mutate.bind(null, target),
    { error: "" },
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || event.currentTarget.querySelector("[data-photo-uploading]"))
      return;
    const form = event.currentTarget;
    const body = new FormData(form);
    const secret = form.elements.namedItem("code");
    if (secret instanceof HTMLInputElement) secret.value = "";
    startTransition(() => dispatch(body));
  }
  return (
    <form
      action={dispatch}
      onSubmit={submit}
      aria-busy={pending}
      className="grid gap-3"
    >
      {children}
      {result.error && (
        <p
          role="alert"
          className="text-label font-semibold text-error"
        >
          {result.error}{" "}
          {result.reauth && (
            <Link
              className="underline"
              href={authPath("login", "/partner")}
            >
              Войти
            </Link>
          )}
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={pending}
          className={buttonClass(
            secondary ? "outline" : "primary",
            "disabled:opacity-60",
          )}
        >
          {pending ? "Выполняем…" : label}
        </button>
      </div>
    </form>
  );
}
