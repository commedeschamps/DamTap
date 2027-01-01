import { offerImagePath } from "../offers/model/images";
import { record } from "../../shared/api/client";
import {
  offerStatuses,
  ownKey,
  pricingPriorities,
  roles,
  statuses,
  uuid,
} from "./model";

function invalid(): never {
  throw new Error("Invalid partner response");
}
const object = (value: unknown) => (record(value) ? value : invalid());
const str = (value: unknown) => (typeof value === "string" ? value : invalid());
const id = (value: unknown) => (uuid.test(str(value)) ? str(value) : invalid());
const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : invalid();
const count = (value: unknown) => {
  const n = number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : invalid();
};
const fraction = (value: unknown) => {
  const n = number(value);
  return n >= 0 && n <= 1 ? n : invalid();
};
const dateTime = (value: unknown) =>
  Number.isFinite(Date.parse(str(value))) ? str(value) : invalid();
const oneOf = <T extends object>(value: unknown, keys: T) => {
  const key = str(value);
  return ownKey(keys, key) ? key : invalid();
};
const array = <T>(value: unknown, item: (data: unknown) => T, max = 100) =>
  Array.isArray(value) && value.length <= max ? value.map(item) : invalid();

export function pageOf<T>(item: (value: unknown) => T) {
  return (data: unknown) => {
    const value = object(data);
    const size = count(value.size);
    const total = count(value.totalElements);
    return {
      items: array(value.items, item, Math.min(size, 100, total)),
      size,
      page: count(value.page),
      total,
    };
  };
}
export type Page<T> = ReturnType<ReturnType<typeof pageOf<T>>>;

export function restaurant(data: unknown) {
  const value = object(data);
  return {
    id: id(value.id),
    name: str(value.name),
    role: oneOf(value.role, roles),
  };
}
export type Restaurant = ReturnType<typeof restaurant>;

export function member(data: unknown) {
  const value = object(data);
  return { subject: str(value.subject), role: oneOf(value.role, roles) };
}

export function location(data: unknown) {
  const value = object(data);
  return {
    id: id(value.id),
    name: str(value.name),
    district: str(value.district),
    address: str(value.address),
    latitude: value.latitude === null ? null : number(value.latitude),
    longitude: value.longitude === null ? null : number(value.longitude),
    hours: array(
      value.hours,
      (data) => {
        const slot = object(data);
        return {
          day: count(slot.dayOfWeek),
          opensAt: str(slot.opensAt),
          closesAt: str(slot.closesAt),
        };
      },
      7,
    ),
  };
}
export type Location = ReturnType<typeof location>;

export function offer(data: unknown) {
  const managed = object(data);
  const value = object(managed.offer);
  const image = str(value.image);
  if (!offerImagePath(image)) invalid();
  return {
    id: id(value.id),
    locationId: id(managed.locationId),
    status: oneOf(managed.status, offerStatuses),
    title: str(value.title),
    category: str(value.category),
    image,
    price: count(value.price),
    oldPrice: count(value.oldPrice),
    quantity: count(value.quantityLeft),
    basePrice: count(managed.basePrice),
    minimumPrice: count(managed.minimumPrice),
    pricingMode: oneOf(managed.pricingMode, { STATIC: true, DYNAMIC: true }),
    pricingPriority:
      managed.pricingPriority === undefined || managed.pricingPriority === null
        ? ("BALANCED" as const)
        : oneOf(managed.pricingPriority, pricingPriorities),
    startsAt: dateTime(value.pickupStartsAt),
    endsAt: dateTime(value.endsAt),
    safeUntil:
      value.safeUntil === undefined || value.safeUntil === null
        ? null
        : dateTime(value.safeUntil),
    instructions: str(value.pickupInstructions),
    allergens: array(value.allergens, str, 20),
  };
}
export type Offer = ReturnType<typeof offer>;

export function reservation(data: unknown) {
  const row = object(data);
  return {
    id: id(row.id),
    offerId: id(row.offerId),
    locationId: id(row.locationId),
    title: str(row.title),
    status: oneOf(row.status, statuses),
    quantity: count(row.quantity),
    price: count(row.unitPrice),
    paidAmount: row.paidAmountKzt == null ? null : count(row.paidAmountKzt),
    paymentRevision:
      row.paymentRevision == null ? 0 : count(row.paymentRevision),
    startsAt: dateTime(row.pickupStartsAt),
    endsAt: dateTime(row.endsAt),
  };
}
export type Reservation = ReturnType<typeof reservation>;

export function paymentRevision(data: unknown) {
  const row = object(data);
  return {
    amount: count(row.amountKzt),
    revision: count(row.revision),
    recordedAt: dateTime(row.recordedAt),
    reason: row.reason == null ? null : str(row.reason),
  };
}
export type PaymentRevision = ReturnType<typeof paymentRevision>;

function metrics(data: unknown) {
  const value = object(data);
  const rates = object(value.rates);
  const status = object(value.reservationsByStatus);
  return {
    reservations: count(value.reservations),
    reserved: count(value.reservedPortions),
    fulfilled: count(value.fulfilledPortions),
    gross: count(value.fulfilledGrossValueKzt),
    active: count(status.active),
    pickedUp: count(status.pickedUp),
    cancelled: count(status.cancelled),
    expired: count(status.expired),
    noShow: count(status.noShow),
    pickupRate: fraction(rates.pickup),
    cancellationRate: fraction(rates.cancellation),
    noShowRate: fraction(rates.noShow),
  };
}
export type Metrics = ReturnType<typeof metrics>;
export const summary = (data: unknown) => metrics(object(data).metrics);
export const daily = (data: unknown) =>
  array(
    object(data).items,
    (data) => {
      const item = object(data);
      const date = str(item.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) invalid();
      return { date, ...metrics(item.metrics) };
    },
    366,
  );
export type Day = ReturnType<typeof daily>[number];

export function rankedOffer(data: unknown) {
  const value = object(data);
  return {
    id: id(value.offerId),
    name: str(value.title),
    locationId: id(value.locationId),
    metrics: metrics(value.metrics),
  };
}
export function rankedLocation(data: unknown) {
  const value = object(data);
  return {
    id: id(value.locationId),
    name: str(value.name),
    metrics: metrics(value.metrics),
  };
}
