export type Reservation = {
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

// Browser requests stay on the Next.js origin; rewrites forward them to Spring.
export async function postApi<T>(path: string, body: unknown, decode: (payload: unknown) => T): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("Не удалось связаться с сервером. Попробуйте позже.");
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || payload === null) {
    const detail = payload && typeof payload === "object" && "detail" in payload ? payload.detail : null;
    throw new Error(typeof detail === "string" ? detail : "Сервис временно недоступен. Попробуйте позже.");
  }
  return decode(payload);
}

/** Validate a server receipt before presenting a successful reservation. No client-supplied price is trusted. */
export function readReservation(payload: unknown): Reservation {
  if (!payload || typeof payload !== "object" ||
      !("id" in payload) || typeof payload.id !== "string" || !payload.id ||
      !("offerId" in payload) || typeof payload.offerId !== "string" || !payload.offerId ||
      !("title" in payload) || typeof payload.title !== "string" ||
      !("venue" in payload) || typeof payload.venue !== "string" ||
      !("address" in payload) || typeof payload.address !== "string" ||
      !("quantity" in payload) || typeof payload.quantity !== "number" || !Number.isSafeInteger(payload.quantity) || payload.quantity < 1 ||
      !("unitPrice" in payload) || typeof payload.unitPrice !== "number" || !Number.isSafeInteger(payload.unitPrice) || payload.unitPrice < 1 ||
      !("totalPrice" in payload) || typeof payload.totalPrice !== "number" || !Number.isSafeInteger(payload.totalPrice) || payload.totalPrice !== payload.quantity * payload.unitPrice ||
      !("quantityLeft" in payload) || typeof payload.quantityLeft !== "number" || !Number.isSafeInteger(payload.quantityLeft) || payload.quantityLeft < 0 ||
      !("pickupStartsAt" in payload) || typeof payload.pickupStartsAt !== "string" || !Number.isFinite(Date.parse(payload.pickupStartsAt)) ||
      !("endsAt" in payload) || typeof payload.endsAt !== "string" || !Number.isFinite(Date.parse(payload.endsAt)) ||
      !("createdAt" in payload) || typeof payload.createdAt !== "string" || !Number.isFinite(Date.parse(payload.createdAt))) {
    throw new Error("Сервер вернул некорректные данные брони. Попробуйте позже.");
  }
  return { id: payload.id, offerId: payload.offerId, title: payload.title, venue: payload.venue, address: payload.address,
    quantity: payload.quantity, unitPrice: payload.unitPrice, totalPrice: payload.totalPrice, quantityLeft: payload.quantityLeft,
    pickupStartsAt: payload.pickupStartsAt, endsAt: payload.endsAt, createdAt: payload.createdAt };
}
