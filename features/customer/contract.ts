import { record } from "@/shared/api/client";
import { location, pageOf } from "@/features/partner/contract";
import { uuid } from "@/features/partner/model";
import { readOffer } from "@/features/offers/api/decoder";
import { offerPhotoId } from "@/features/offers/model/images";

export const preferenceCategories = [
  "ready",
  "bakery",
  "fruits",
  "dairy",
  "meat",
  "groceries",
  "drinks",
] as const;

const languages = ["ru", "kk", "en"] as const;
export type Preferences = ReturnType<typeof readPreferences>;
export type Profile = ReturnType<typeof readProfile>;

function invalid(): never {
  throw new Error("Invalid customer response");
}

function object(input: unknown) {
  return record(input) ? input : invalid();
}

function text(input: unknown) {
  return typeof input === "string" && input.trim() ? input : invalid();
}

function flag(input: unknown) {
  return typeof input === "boolean" ? input : invalid();
}

function choice<T extends string>(input: unknown, values: readonly T[]): T {
  return values.find((value) => input === value) ?? invalid();
}

function array<T>(
  input: unknown,
  maximum: number,
  decode: (item: unknown) => T,
) {
  return Array.isArray(input) && input.length <= maximum
    ? input.map(decode)
    : invalid();
}

function id(input: unknown) {
  const value = text(input);
  return uuid.test(value) ? value : invalid();
}

function date(input: unknown) {
  const value = text(input);
  return Number.isFinite(Date.parse(value)) ? value : invalid();
}

export const favoriteId = /^[A-Za-z0-9_-]{1,36}$/;

export function readFavorites(input: unknown) {
  return array(input, 500, (item) => {
    const value = text(item);
    return favoriteId.test(value) ? value : invalid();
  });
}

export function readPreferences(input: unknown) {
  const value = object(input);
  return {
    language: choice(value.language, languages),
    pickupReminders: flag(value.pickupReminders),
    newOfferNotifications: flag(value.newOfferNotifications),
    categories: array(value.categories, 7, (item) =>
      choice(item, preferenceCategories),
    ),
  };
}

export function readProfile(input: unknown) {
  const value = object(input);
  return {
    preferences: readPreferences(value.preferences),
    favorites: readFavorites(value.favorites),
  };
}

function displayRestaurant(input: unknown) {
  const value = object(input);
  return { id: id(value.id), name: text(value.name) };
}

export const readFollowing = pageOf((input) => ({
  ...displayRestaurant(input),
  available: flag(object(input).available),
}));

export function readFollowState(input: unknown) {
  return flag(object(input).following);
}

export function readRecommendations(input: unknown) {
  return array(input, 6, readOffer);
}

export function readPublicRestaurant(input: unknown) {
  const value = object(input);
  return {
    ...displayRestaurant(value),
    locations: pageOf(location)(value.locations),
    offers: pageOf(readOffer)(value.offers),
    photos: array(value.photos, 3, (input) => {
      const path = text(input);
      return offerPhotoId(path) ? path : invalid();
    }),
  };
}

function noticeId(input: unknown) {
  const value = text(input);
  return /^[1-9]\d{0,18}$/.test(value) ? value : invalid();
}

export function readUnread(input: unknown) {
  const value = object(input).unread;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : invalid();
}

const noticeTypes = [
  "CONFIRMED",
  "CANCELLED",
  "PICKUP_REMINDER",
  "PICKED_UP",
  "EXPIRED",
  "NEW_OFFERS",
] as const;

function notice(input: unknown) {
  const value = object(input);
  return {
    id: noticeId(value.id),
    type: choice(value.type, noticeTypes),
    title: text(value.title),
    reservationId: value.reservationId == null ? null : id(value.reservationId),
    restaurantId: value.restaurantId == null ? null : id(value.restaurantId),
    pickupDeadline:
      value.pickupDeadline == null ? null : date(value.pickupDeadline),
    createdAt: date(value.createdAt),
    read: flag(value.read),
  };
}

export type Notice = ReturnType<typeof notice>;

export function readInbox(input: unknown) {
  const value = object(input);
  return {
    items: array(value.items, 50, notice),
    nextBefore: value.nextBefore == null ? null : noticeId(value.nextBefore),
    unread: readUnread(value),
  };
}
