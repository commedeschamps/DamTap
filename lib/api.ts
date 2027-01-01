import { requestApi } from "../shared/api/client";

export type Reservation = {
  restaurantId?: string;
  paidAmountKzt?: number;
  status?: "ACTIVE" | "PICKED_UP" | "CANCELLED" | "EXPIRED" | "NO_SHOW";
  requiresPickupCode?: boolean;
  pickupInstructions?: string;
  id: string;
  offerId: string;
  title: string;
  venue: string;
  address: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  quantityLeft: number;
  pickupStartsAt: string;
  endsAt: string;
  createdAt: string;
};

export type PartnerReceipt = { id: string; createdAt: string };

// Browser requests use the existing same-origin rewrite. No credentials are invented.
export function postApi<T>(
  path: string,
  body: unknown,
  decode: (payload: unknown) => T,
): Promise<T> {
  return requestApi(`/api/${path}`, decode, { method: "POST", body });
}

/** Validate a server receipt before presenting a successful reservation. No client-supplied price is trusted. */
export function readReservation(payload: unknown): Reservation {
  if (
    !payload ||
    typeof payload !== "object" ||
    !("id" in payload) ||
    typeof payload.id !== "string" ||
    !payload.id ||
    !("offerId" in payload) ||
    typeof payload.offerId !== "string" ||
    !payload.offerId ||
    !("title" in payload) ||
    typeof payload.title !== "string" ||
    !("venue" in payload) ||
    typeof payload.venue !== "string" ||
    !("address" in payload) ||
    typeof payload.address !== "string" ||
    !("quantity" in payload) ||
    typeof payload.quantity !== "number" ||
    !Number.isSafeInteger(payload.quantity) ||
    payload.quantity < 1 ||
    !("unitPrice" in payload) ||
    typeof payload.unitPrice !== "number" ||
    !Number.isSafeInteger(payload.unitPrice) ||
    payload.unitPrice < 1 ||
    !("totalPrice" in payload) ||
    typeof payload.totalPrice !== "number" ||
    !Number.isSafeInteger(payload.totalPrice) ||
    payload.totalPrice !== payload.quantity * payload.unitPrice ||
    !("quantityLeft" in payload) ||
    typeof payload.quantityLeft !== "number" ||
    !Number.isSafeInteger(payload.quantityLeft) ||
    payload.quantityLeft < 0 ||
    !("pickupStartsAt" in payload) ||
    typeof payload.pickupStartsAt !== "string" ||
    !Number.isFinite(Date.parse(payload.pickupStartsAt)) ||
    !("endsAt" in payload) ||
    typeof payload.endsAt !== "string" ||
    !Number.isFinite(Date.parse(payload.endsAt)) ||
    Date.parse(payload.endsAt) <= Date.parse(payload.pickupStartsAt) ||
    !("createdAt" in payload) ||
    typeof payload.createdAt !== "string" ||
    !Number.isFinite(Date.parse(payload.createdAt))
  ) {
    throw new Error(
      "Сервер вернул некорректные данные брони. Попробуйте позже.",
    );
  }
  const status = "status" in payload ? payload.status : undefined;
  if (
    status !== undefined &&
    status !== "ACTIVE" &&
    status !== "PICKED_UP" &&
    status !== "CANCELLED" &&
    status !== "EXPIRED" &&
    status !== "NO_SHOW"
  )
    throw new Error(
      "Сервер вернул некорректные данные брони. Попробуйте позже.",
    );
  const paid = "paidAmountKzt" in payload ? payload.paidAmountKzt : undefined;
  if (
    paid != null &&
    (typeof paid !== "number" ||
      !Number.isSafeInteger(paid) ||
      paid < 0 ||
      status !== "PICKED_UP")
  ) {
    throw new Error("Сервер вернул некорректные данные оплаты.");
  }
  const restaurant =
    "restaurantId" in payload ? payload.restaurantId : undefined;
  return {
    ...(typeof restaurant === "string" &&
    /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(restaurant)
      ? { restaurantId: restaurant }
      : {}),
    ...(status ? { status } : {}),
    ...(paid != null ? { paidAmountKzt: paid } : {}),
    ...("requiresPickupCode" in payload && payload.requiresPickupCode === true
      ? { requiresPickupCode: true }
      : {}),
    ...("pickupInstructions" in payload &&
    typeof payload.pickupInstructions === "string"
      ? { pickupInstructions: payload.pickupInstructions }
      : {}),
    id: payload.id,
    offerId: payload.offerId,
    title: payload.title,
    venue: payload.venue,
    address: payload.address,
    quantity: payload.quantity,
    unitPrice: payload.unitPrice,
    totalPrice: payload.totalPrice,
    quantityLeft: payload.quantityLeft,
    pickupStartsAt: payload.pickupStartsAt,
    endsAt: payload.endsAt,
    createdAt: payload.createdAt,
  };
}
