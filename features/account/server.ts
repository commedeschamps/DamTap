import { cache } from "react";
import { getPartner } from "@/features/partner/server";
import { pageOf, restaurant } from "@/features/partner/contract";

export const partnerAccess = cache(async () => {
  try {
    return (
      (await getPartner("", pageOf(restaurant), { page: 0, size: 1 })).items
        .length > 0
    );
  } catch {
    return false;
  }
});
