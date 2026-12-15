import {
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";
import { PRICE_LIMIT } from "./catalogue";

export const catalogueParsers = {
  nearby: parseAsBoolean.withDefault(false),
  radius: parseAsInteger.withDefault(3),
  page: parseAsInteger.withDefault(0),
  q: parseAsString.withDefault(""),
  category: parseAsStringLiteral([
    "all",
    "ready",
    "bakery",
    "desserts",
    "soups",
    "sushi",
    "salads",
    "fruits",
    "dairy",
    "meat",
    "groceries",
    "drinks",
  ] as const).withDefault("all"),
  district: parseAsString.withDefault(""),
  min: parseAsInteger.withDefault(0),
  now: parseAsBoolean.withDefault(false),
  max: parseAsInteger.withDefault(PRICE_LIMIT),
  sort: parseAsStringLiteral([
    "recommended",
    "price",
    "ending",
    "discount",
    "distance",
  ] as const).withDefault("recommended"),
  favorites: parseAsBoolean.withDefault(false),
  soon: parseAsBoolean.withDefault(false),
  view: parseAsStringLiteral(["list", "map"] as const).withDefault("list"),
};
