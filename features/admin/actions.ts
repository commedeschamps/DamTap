"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { readConfig } from "@/features/auth/server/config";
import { uuid } from "@/features/partner/model";
import { ApiError } from "@/shared/api/client";
import { approvedRestaurant } from "./contract";
import { adminRequest } from "./server";

export type ApproveResult = {
  ok: boolean;
  name: string;
  error: string;
  reauth?: boolean;
};

export async function approveApplication(
  id: string,
  _previous: ApproveResult,
): Promise<ApproveResult> {
  void _previous;
  try {
    if ((await headers()).get("origin") !== readConfig().origin) {
      return {
        ok: false,
        name: "",
        error: "Откройте страницу администрирования DamTap и повторите.",
      };
    }
    if (!uuid.test(id)) {
      return {
        ok: false,
        name: "",
        error: "Некорректный идентификатор заявки.",
      };
    }
    const response = await adminRequest(
      "/" + id + "/approve",
      {},
      { method: "POST" },
    );
    const created = approvedRestaurant(await response.json());
    revalidatePath("/admin");
    return { ok: true, name: created.name, error: "" };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) {
        return {
          ok: false,
          name: "",
          error: "Сессия истекла. Войдите снова.",
          reauth: true,
        };
      }
      if (error.status === 403) {
        return {
          ok: false,
          name: "",
          error: "Недостаточно прав администратора.",
        };
      }
      if (error.status === 404) {
        return { ok: false, name: "", error: "Заявка не найдена." };
      }
      if (error.status === 409) {
        return {
          ok: false,
          name: "",
          error: "Заявка уже обработана или требует подтверждённого аккаунта.",
        };
      }
      if (error.status === 429) {
        return {
          ok: false,
          name: "",
          error: "Слишком много запросов. Повторите позже.",
        };
      }
      if (error.status < 500 && typeof error.problem?.detail === "string") {
        return { ok: false, name: "", error: error.problem.detail };
      }
    }
    return {
      ok: false,
      name: "",
      error: "Не удалось одобрить заявку. Обновите страницу перед повтором.",
    };
  }
}
