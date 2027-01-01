"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { readConfig } from "@/features/auth/server/config";
import { ApiError } from "@/shared/api/client";
import { operationPath, requiresReason, type MutableSection } from "./model";
import { adminRequest } from "./server";

export type MutationState = { success: boolean; error: string };

export async function mutateAdmin(
  section: MutableSection,
  id: string,
  operation: string,
  previous: MutationState,
  form: FormData,
): Promise<MutationState> {
  void previous;
  try {
    if ((await headers()).get("origin") !== readConfig().origin) {
      return {
        success: false,
        error: "Откройте кабинет DamTap и повторите действие.",
      };
    }
    const path = operationPath(section, id, operation);
    const reason = form.get("reason");
    let body;
    if (requiresReason(operation)) {
      if (
        typeof reason !== "string" ||
        !reason.trim() ||
        reason.length > 1000
      ) {
        return {
          success: false,
          error: "Введите текст длиной от 1 до 1000 символов.",
        };
      }
      body = { reason: reason.trim() };
    }
    await adminRequest(path, {}, { method: "POST", body });
    revalidatePath("/admin");
    revalidatePath("/partner");
    return { success: true, error: "" };
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) {
      const detail = error.problem?.detail;
      if (typeof detail === "string") return { success: false, error: detail };
    }
    return {
      success: false,
      error: "Не удалось сохранить. Обновите страницу и проверьте статус.",
    };
  }
}
