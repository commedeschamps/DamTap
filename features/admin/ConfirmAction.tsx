"use client";

import { useActionState, useId, useRef } from "react";
import { buttonClass } from "@/components/ui/actions";
import { mutateAdmin, type MutationState } from "./actions";
import { requiresReason, type MutableSection } from "./model";

export default function ConfirmAction({
  section,
  id,
  operation,
  label,
}: {
  section: MutableSection;
  id: string;
  operation: string;
  label: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [state, dispatch, pending] = useActionState(
    async (previous: MutationState, form: FormData) => {
      const result = await mutateAdmin(section, id, operation, previous, form);
      if (result.success) dialog.current?.close();
      return result;
    },
    { success: false, error: "" },
  );

  return (
    <div>
      <button
        type="button"
        className={buttonClass("outline")}
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={heading}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
        className="m-auto w-[min(92vw,28rem)] rounded-card border border-border bg-surface p-5 text-text shadow-dialog backdrop:bg-overlay"
      >
        <form
          action={dispatch}
          aria-busy={pending}
          className="grid gap-4"
        >
          <h2
            id={heading}
            className="text-title font-extrabold"
          >
            {label}
          </h2>
          {requiresReason(operation) && (
            <label className="grid gap-2 text-label font-bold">
              {operation === "COMMENT" ? "Комментарий" : "Причина"}
              <textarea
                name="reason"
                required
                maxLength={1000}
                rows={4}
                className="rounded-small border border-control-border p-2 font-normal"
              />
              <span className="text-meta font-normal text-muted-readable">
                Текст сохраняется в журнале. Исключите коды выдачи и секреты.
              </span>
            </label>
          )}
          {state.error && (
            <p
              role="alert"
              className="text-label text-error"
            >
              {state.error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={buttonClass("outline")}
              disabled={pending}
              onClick={() => dialog.current?.close()}
            >
              Назад
            </button>
            <button
              type="submit"
              className={buttonClass()}
              disabled={pending}
            >
              {pending ? "Сохраняем…" : "Подтвердить"}
            </button>
          </div>
        </form>
      </dialog>
      {state.success && (
        <p
          role="status"
          className="mt-2 text-meta font-bold text-success"
        >
          Действие сохранено.
        </p>
      )}
    </div>
  );
}
