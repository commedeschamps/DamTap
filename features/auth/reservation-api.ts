import { readReservation } from "../../lib/api";
import { ApiError, record, requestApi } from "../../shared/api/client";
import { privatePost } from "./api";
import type { ReservationAttempt } from "./reservation-attempt";
import { historyPageSize, isUnitPrice } from "./reservation-input";

export function reservationHistory(page: number, signal: AbortSignal) {
  const query = new URLSearchParams({
    page: String(page),
    size: String(historyPageSize),
  });
  return requestApi(
    "/api/auth/v2/reservations?" + query.toString(),
    (data) => {
      if (
        !record(data) ||
        data.page !== page ||
        data.size !== historyPageSize ||
        typeof data.totalElements !== "number" ||
        !Number.isSafeInteger(data.totalElements) ||
        data.totalElements < 0 ||
        !Array.isArray(data.items) ||
        data.items.length > historyPageSize ||
        data.items.length > data.totalElements
      ) {
        throw new Error();
      }
      return {
        items: data.items.map(readReservation),
        totalElements: data.totalElements,
      };
    },
    { signal },
  );
}

export function changedUnitPrice(error: unknown) {
  if (
    error instanceof ApiError &&
    error.status === 409 &&
    error.problem?.code === "PRICE_CHANGED" &&
    isUnitPrice(error.problem.currentUnitPrice)
  ) {
    return error.problem.currentUnitPrice;
  }
  return null;
}

export function uncertainReservation(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.kind === "json" ||
      error.kind === "schema" ||
      error.kind === "network" ||
      error.kind === "timeout" ||
      error.status >= 500)
  );
}

export async function createReservation(
  attempt: ReservationAttempt,
  signal?: AbortSignal,
) {
  const options = privatePost(attempt.input);
  const send = () =>
    requestApi(
      "/api/auth/reservations",
      (data) => {
        const receipt = readReservation(data);
        if (
          receipt.offerId !== attempt.input.offerId ||
          receipt.quantity !== attempt.input.quantity ||
          receipt.unitPrice !== attempt.input.expectedUnitPrice ||
          !receipt.status
        ) {
          throw new Error();
        }
        return receipt;
      },
      {
        ...options,
        signal,
        headers: { ...options.headers, "Idempotency-Key": attempt.key },
      },
    );
  try {
    return await send();
  } catch (error) {
    if (
      signal?.aborted ||
      !(error instanceof ApiError) ||
      !(
        error.kind === "network" ||
        error.kind === "timeout" ||
        [502, 504].includes(error.status)
      )
    ) {
      throw error;
    }
    return await send();
  }
}

export function cancelReservation(id: string) {
  return requestApi(
    "/api/auth/reservations/" + encodeURIComponent(id) + "/cancel",
    readReservation,
    privatePost({}),
  );
}

export function issuePickupCode(id: string) {
  return requestApi(
    "/api/auth/reservations/" + encodeURIComponent(id) + "/pickup-code",
    (payload) => {
      if (
        !record(payload) ||
        typeof payload.code !== "string" ||
        !/^[A-Za-z0-9_-]{22}$/.test(payload.code)
      ) {
        throw new Error();
      }
      return payload.code;
    },
    privatePost({}),
  );
}
