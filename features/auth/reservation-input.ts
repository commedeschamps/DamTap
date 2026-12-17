import { record } from "../../shared/api/client";

export const maxPortions = 3;
export const historyPageSize = 20;
export const lastHistoryPage = 100_000;

export type ReservationInput = {
  offerId: string;
  quantity: number;
  expectedUnitPrice: number;
};

export function isUnitPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= 1_000_000
  );
}

export function isReservationInput(value: unknown): value is ReservationInput {
  return (
    record(value) &&
    Object.keys(value).length === 3 &&
    typeof value.offerId === "string" &&
    !!value.offerId.trim() &&
    value.offerId.length <= 36 &&
    typeof value.quantity === "number" &&
    Number.isSafeInteger(value.quantity) &&
    value.quantity >= 1 &&
    value.quantity <= maxPortions &&
    isUnitPrice(value.expectedUnitPrice)
  );
}

export function isReservationKey(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}
