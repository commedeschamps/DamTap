import { record } from "../../shared/api/client";
import {
  isReservationInput,
  isReservationKey,
  type ReservationInput,
} from "./reservation-input";

export type ReservationAttempt = {
  input: ReservationInput;
  key: string;
};

function storageKey(customer: string, offerId: string) {
  return "damtap:reservation:" + JSON.stringify([customer, offerId]);
}

export function pendingReservation(customer: string, offerId: string) {
  try {
    const stored = sessionStorage.getItem(storageKey(customer, offerId));
    const attempt: unknown = stored && JSON.parse(stored);
    if (
      record(attempt) &&
      isReservationKey(attempt.key) &&
      isReservationInput(attempt.input) &&
      attempt.input.offerId === offerId
    ) {
      return { input: attempt.input, key: attempt.key };
    }
  } catch {
    // The open dialog can still retry when browser storage is unavailable.
  }
  return null;
}

export function rememberReservation(
  customer: string,
  attempt: ReservationAttempt,
) {
  try {
    sessionStorage.setItem(
      storageKey(customer, attempt.input.offerId),
      JSON.stringify(attempt),
    );
  } catch {
    // The dialog keeps the attempt in memory.
  }
}

export function clearReservation(
  customer: string,
  attempt: ReservationAttempt,
) {
  try {
    const { offerId } = attempt.input;
    if (pendingReservation(customer, offerId)?.key === attempt.key) {
      sessionStorage.removeItem(storageKey(customer, offerId));
    }
  } catch {
    // A later replay still uses the original server key.
  }
}

export function reservationAttempt(
  input: ReservationInput,
  previous: ReservationAttempt | null,
) {
  if (
    previous?.input.offerId === input.offerId &&
    previous.input.quantity === input.quantity &&
    previous.input.expectedUnitPrice === input.expectedUnitPrice
  ) {
    return previous;
  }
  return { input, key: crypto.randomUUID() };
}
