"use client";

import CustomerOfferList from "@/features/customer/CustomerOfferList";
import { readRecommendations } from "@/features/customer/contract";
import useCustomerRead from "@/features/customer/useCustomerRead";
import useAccountClock from "./useAccountClock";
import { AccountLoadError, AccountSkeleton } from "./ui";

export default function Recommendations() {
  const { data, failed, reload } = useCustomerRead(
    "recommendations",
    readRecommendations,
  );
  const now = useAccountClock(data?.map((item) => item.endsAt) ?? []);
  const available =
    data?.filter((offer) => Date.parse(offer.endsAt) > now) ?? [];

  if (data && !available.length && !failed) return null;
  return (
    <section
      className="grid gap-4"
      aria-labelledby="personal-offers"
    >
      <h2
        id="personal-offers"
        className="text-dialog leading-tight font-extrabold tracking-tight"
      >
        Для вас
      </h2>
      {failed && (
        <AccountLoadError retry={reload}>
          Не удалось загрузить предложения для вас.
        </AccountLoadError>
      )}
      {!data && !failed && <AccountSkeleton />}
      {now > 0 && available.length > 0 && (
        <CustomerOfferList
          offers={available}
          now={now}
        />
      )}
    </section>
  );
}
