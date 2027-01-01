"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { readConfig } from "@/features/auth/server/config";
import { offerImagePath, offerPhotoId } from "../offers/model/images";
import { ApiError } from "@/shared/api/client";
import {
  href,
  isDate,
  pricingPriorities,
  readScope,
  toLocalInput,
  uuid,
  type Scope,
} from "./model";
import { partnerRequest, type PartnerInit } from "./server";

type Operation =
  | "create"
  | "edit"
  | "photo"
  | "publish"
  | "withdraw"
  | "stock"
  | "reconcile"
  | "confirm-day"
  | "reopen-day"
  | "pricing"
  | "pickup"
  | "payment"
  | "no-show"
  | "new-location"
  | "edit-location"
  | "grant"
  | "revoke";
export type Mutation = {
  op: Operation;
  restaurant: string;
  id?: string;
  scope: Scope;
};
export type Result = { error: string; reauth?: boolean };

class InvalidForm extends Error {}

class Values {
  constructor(private readonly form: FormData) {}
  text(name: string, max: number, optional = false) {
    const raw = this.form.get(name);
    const value = typeof raw === "string" ? raw.trim() : "";
    if ((!optional && !value) || value.length > max) {
      throw new InvalidForm("Проверьте обязательные поля и длину значений.");
    }
    return value;
  }
  integer(name: string, min: number, max: number, optional = false) {
    const raw = this.text(name, 10, optional);
    if (!raw && optional) return undefined;
    const n = Number(raw);
    if (!/^-?\d+$/.test(raw) || n < min || n > max) {
      throw new InvalidForm("Проверьте диапазон цены и количество порций.");
    }
    return n;
  }
  option(name: string, options: string[]) {
    const value = this.text(name, 36);
    if (!options.includes(value))
      throw new InvalidForm("Выберите значение из списка.");
    return value;
  }
  coordinate(name: string, max: number) {
    const raw = this.text(name, 25, true).replace(",", ".");
    if (!raw) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || Math.abs(value) > max) {
      throw new InvalidForm("Проверьте координаты точки.");
    }
    return value;
  }
}

function almatyInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) {
    throw new InvalidForm("Укажите дату и время выдачи.");
  }
  const normalized = value.length === 16 ? value + ":00" : value;
  const naive = Date.parse(normalized + "Z");
  if (!Number.isFinite(naive)) throw new InvalidForm("Проверьте дату выдачи.");
  const local = Date.parse(toLocalInput(new Date(naive).toISOString()) + "Z");
  const instant = new Date(naive * 2 - local).toISOString();
  if (toLocalInput(instant) !== normalized)
    throw new InvalidForm("Проверьте местное время выдачи.");
  return instant;
}

const priorityOptions = Object.keys(pricingPriorities);

function draft(input: Values) {
  const locationId = input.text("locationId", 36);
  const image =
    input.text("image", 255, true) || input.text("legacyImage", 255, true);
  if (!offerImagePath(image))
    throw new InvalidForm("Добавьте фото предложения.");
  const allergens = input
    .text("allergens", 1640, true)
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
  if (
    !uuid.test(locationId) ||
    allergens.length > 20 ||
    allergens.some((item) => item.length > 80)
  ) {
    throw new InvalidForm("Проверьте точку выдачи и список аллергенов.");
  }
  const pickupStartsAt = almatyInput(input.text("start", 19));
  const endsAt = almatyInput(input.text("end", 19));
  if (pickupStartsAt >= endsAt)
    throw new InvalidForm("Конец выдачи должен быть позже начала.");
  const rawSafeUntil = input.text("safeUntil", 19, true);
  const safeUntil = rawSafeUntil ? almatyInput(rawSafeUntil) : null;
  if (safeUntil && safeUntil < endsAt) {
    throw new InvalidForm(
      "Срок безопасного употребления не может быть раньше окончания выдачи.",
    );
  }
  return {
    locationId,
    image,
    allergens,
    pickupStartsAt,
    endsAt,
    safeUntil,
    title: input.text("title", 160),
    category: input.option("category", [
      "ready",
      "bakery",
      "fruits",
      "dairy",
      "meat",
      "groceries",
      "drinks",
    ]),
    price: input.integer("price", 1, 1_000_000),
    oldPrice: input.integer("oldPrice", 1, 1_000_000),
    minimumPrice: input.integer("minimumPrice", 1, 1_000_000, true),
    quantity: input.integer("quantity", 0, 10_000),
    pickupInstructions: input.text("instructions", 1000),
    pricingMode: input.option("mode", ["STATIC", "DYNAMIC"]),
    pricingPriority: input.option("priority", priorityOptions),
  };
}

function hours(input: Values) {
  const normalized = (value: string) =>
    value.length === 5 ? value + ":00" : value;
  return Array.from({ length: 7 }, (_, index) => index + 1).flatMap((day) => {
    const opensAt = input.text("opens" + day, 8, true);
    const closesAt = input.text("closes" + day, 8, true);
    if (!opensAt && !closesAt) return [];
    const format = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
    if (
      !format.test(opensAt) ||
      !format.test(closesAt) ||
      normalized(opensAt) >= normalized(closesAt)
    ) {
      throw new InvalidForm(
        "Укажите корректное начало и конец работы для выбранных дней.",
      );
    }
    return [{ dayOfWeek: day, opensAt, closesAt }];
  });
}

function location(input: Values) {
  const schedule = hours(input);
  const latitude = input.coordinate("latitude", 90);
  const longitude = input.coordinate("longitude", 180);
  if (
    !schedule.length ||
    (latitude === undefined) !== (longitude === undefined)
  ) {
    throw new InvalidForm(
      "Добавьте часы работы и укажите обе координаты, если они нужны.",
    );
  }
  return {
    hours: schedule,
    latitude,
    longitude,
    name: input.text("name", 120),
    address: input.text("address", 240),
    district: input.text("district", 100),
  };
}

function planCloseout(
  op: "reconcile" | "confirm-day" | "reopen-day",
  id: string,
  input: Values,
): [string, PartnerInit] {
  const day = input.text("day", 10);
  if (!isDate(day)) throw new InvalidForm("Выберите дату торгового дня.");
  const path = "/closeouts/" + day;
  const common = {
    expectedRevision: input.integer("revision", 0, 2_147_483_646),
    reason: input.text("reason", 200, true) || null,
  };
  if (op === "reconcile") {
    return [
      path + "/offers/" + id + "/reconciliation",
      {
        method: "PUT",
        body: {
          ...common,
          remaining: input.integer("remaining", 0, 10_000),
          donated: input.integer("donated", 0, 10_000),
          discarded: input.integer("discarded", 0, 10_000),
          other: input.integer("other", 0, 10_000),
          wasteGrams: input.integer("grams", 0, 10_000_000, true),
          otherNote: input.text("otherNote", 200, true) || null,
        },
      },
    ];
  }
  if (op === "confirm-day" && input.text("confirmed", 3, true) !== "on") {
    throw new InvalidForm("Подтвердите, что сверка завершена.");
  }
  return [
    path + (op === "confirm-day" ? "/confirm" : "/reopen"),
    {
      method: "POST",
      body: common,
    },
  ];
}

function plan(op: Operation, id: string, input: Values): [string, PartnerInit] {
  const offer = "/offers/" + id;
  const order = "/reservations/" + id;
  const post = (path: string, body?: object): [string, PartnerInit] => [
    path,
    { method: "POST", body },
  ];
  switch (op) {
    case "create":
      return post("/offers", draft(input));
    case "edit":
      return [offer, { method: "PUT", body: draft(input) }];
    case "photo": {
      const image = input.text("image", 255, true);
      if (!offerPhotoId(image)) throw new InvalidForm("Загрузите новое фото.");
      return [offer + "/photo", { method: "PUT", body: { image } }];
    }
    case "publish":
    case "withdraw":
      return post(offer + "/" + op);
    case "stock": {
      const adjustment = input.integer("adjustment", -10_000, 10_000);
      if (!adjustment)
        throw new InvalidForm("Введите ненулевое изменение остатка.");
      return post(offer + "/stock", {
        adjustment,
        reason: input.text("reason", 200, true) || null,
      });
    }
    case "reconcile":
    case "confirm-day":
    case "reopen-day":
      return planCloseout(op, id, input);
    case "pricing":
      return post(offer + "/pricing", {
        price: input.integer("price", 1, 1_000_000),
        minimumPrice: input.integer("minimumPrice", 1, 1_000_000, true),
        reason: input.text("reason", 200),
        pricingMode: input.option("mode", ["STATIC", "DYNAMIC"]),
        pricingPriority: input.option("priority", priorityOptions),
      });
    case "pickup": {
      const code = input.text("code", 22);
      if (!/^[A-Za-z0-9_-]{22}$/.test(code))
        throw new InvalidForm("Проверьте 22 символа кода выдачи.");
      return post(order + "/pickup", { code });
    }
    case "payment": {
      const requestId = input.text("requestId", 36);
      if (!uuid.test(requestId))
        throw new InvalidForm("Обновите форму оплаты.");
      return post(order + "/payment", {
        requestId,
        amountKzt: input.integer("amount", 0, 3_000_000),
        expectedRevision: input.integer("revision", 0, 2_147_483_646),
        reason: input.text("reason", 200, true) || null,
      });
    }
    case "no-show":
      return post(order + "/no-show");
    case "new-location":
      return post("/locations", location(input));
    case "edit-location":
      return ["/locations/" + id, { method: "PUT", body: location(input) }];
    case "grant":
    case "revoke":
      return post(op === "grant" ? "/members" : "/members/revoke", {
        subject: input.text("subject", 200),
      });
  }
}

export async function mutate(
  target: Mutation,
  _previous: Result,
  form: FormData,
): Promise<Result> {
  try {
    if ((await headers()).get("origin") !== readConfig().origin) {
      return { error: "Откройте кабинет DamTap и повторите действие." };
    }
    const { restaurant, id = "", op } = target;
    if (!uuid.test(restaurant) || (id && !uuid.test(id))) {
      return { error: "Проверьте выбранное заведение и запись." };
    }
    const [path, init] = plan(op, id, new Values(form));
    const response = await partnerRequest("/" + restaurant + path, {}, init);
    await response.body?.cancel();
  } catch (error) {
    if (error instanceof InvalidForm) return { error: error.message };
    if (error instanceof ApiError) {
      if (error.status === 401)
        return { error: "Сессия истекла. Войдите снова.", reauth: true };
      if (error.status === 403 || error.status === 404) {
        return {
          error: "Запись недоступна. Проверьте доступ и обновите страницу.",
        };
      }
      if (error.status === 429)
        return { error: "Слишком много запросов. Повторите позже." };
      if (error.status < 500 && typeof error.problem?.detail === "string") {
        return { error: error.problem.detail };
      }
    }
    return {
      error:
        "Не удалось подтвердить результат. Обновите данные перед повтором.",
    };
  }
  revalidatePath("/partner");
  // Rebuild the dashboard location from allowlisted search fields.
  const scope = readScope(
    Object.fromEntries(
      new URL(href(target.scope), "http://localhost").searchParams,
    ),
  );
  const next = href(scope, {
    restaurant: target.restaurant,
    op: undefined,
    id: undefined,
  });
  redirect(next + (next.includes("?") ? "&" : "?") + "saved=1");
}
