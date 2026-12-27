"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/actions";
import { authPath } from "@/features/auth/model";
import { approveApplication } from "./actions";

export default function ApproveButton({ id }: { id: string }) {
  const [state, dispatch, pending] = useActionState(
    approveApplication.bind(null, id),
    { ok: false, name: "", error: "" },
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || state.ok) return;
    startTransition(() => dispatch());
  }

  if (state.ok) {
    return (
      <span
        role="status"
        className="text-label font-semibold text-success"
      >
        Одобрено: {state.name}
      </span>
    );
  }

  return (
    <form
      action={dispatch}
      onSubmit={submit}
      aria-busy={pending}
      className="grid gap-1.5"
    >
      <div>
        <button
          type="submit"
          disabled={pending}
          className={buttonClass("outline", "px-3 disabled:opacity-60")}
        >
          {pending ? "Одобряем…" : "Одобрить"}
        </button>
      </div>
      {state.error && (
        <p
          role="alert"
          className="text-meta font-semibold text-error"
        >
          {state.error}{" "}
          {state.reauth && (
            <Link
              className="underline"
              href={authPath("login", "/admin")}
            >
              Войти
            </Link>
          )}
        </p>
      )}
    </form>
  );
}
