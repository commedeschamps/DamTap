import { record } from "../../shared/api/client";
import { pageOf } from "../partner/contract";
import { uuid } from "../partner/model";

function invalid(): never {
  throw new Error("Invalid admin response");
}

const object = (value: unknown) => (record(value) ? value : invalid());
const str = (value: unknown) => (typeof value === "string" ? value : invalid());
const id = (value: unknown) => (uuid.test(str(value)) ? str(value) : invalid());
const dateTime = (value: unknown) =>
  Number.isFinite(Date.parse(str(value))) ? str(value) : invalid();

export function partnerApplication(data: unknown) {
  const value = object(data);
  return {
    id: id(value.id),
    venue: str(value.venue),
    email: str(value.email),
    createdAt: dateTime(value.createdAt),
  };
}
export type PartnerApplication = ReturnType<typeof partnerApplication>;

export const applicationsPage = pageOf(partnerApplication);

export function approvedRestaurant(data: unknown) {
  const value = object(data);
  return {
    id: id(value.id),
    name: str(value.name),
  };
}
export type ApprovedRestaurant = ReturnType<typeof approvedRestaurant>;
