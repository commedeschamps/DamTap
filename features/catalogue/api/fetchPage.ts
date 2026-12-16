import { requestApi } from "../../../shared/api/client";
import { readHomePage, readOfferPage } from "../../offers/api/decoder";
import type { Coordinates } from "../model/filters";

export function fetchCataloguePage(
  params: string,
  signal: AbortSignal,
  origin: Coordinates | null,
  home = false,
) {
  return requestApi(
    `/api/v2/offers?${params}`,
    home ? readHomePage : readOfferPage,
    {
      signal,
      headers: origin
        ? {
            "X-User-Latitude": String(origin.latitude),
            "X-User-Longitude": String(origin.longitude),
          }
        : undefined,
    },
  );
}
