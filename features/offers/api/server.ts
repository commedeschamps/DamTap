import "server-only";
import { cache } from "react";
import { serverApi } from "../../../shared/api/server";
import { readHomePage, readOffer, readOfferPage } from "./decoder";

export const getOffer = cache(async (id: string) => ({
  ...(await serverApi(`offers/${encodeURIComponent(id)}`, readOffer)),
  initialNow: Date.now(),
}));
export async function getCatalogue(query: string) {
  return {
    ...(await serverApi(`v2/offers?${query}`, readOfferPage)),
    initialNow: Date.now(),
  };
}

export function getHomePage(query: string) {
  return serverApi(`v2/offers?${query}`, readHomePage);
}
