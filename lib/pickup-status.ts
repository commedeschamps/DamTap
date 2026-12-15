import { pickupWindow } from "./pickup-time";
import type { Offer } from "../features/offers/model/offer";

const plural = new Intl.PluralRules("ru");
const minuteWords: Record<string, string> = { one: "минуту", few: "минуты" };
const minutesWord = (minutes: number) =>
  minuteWords[plural.select(minutes)] ?? "минут";

export function pickupStatus(
  offer: Pick<Offer, "pickupStartsAt" | "endsAt" | "quantityLeft">,
  now: number,
) {
  if (!(Date.parse(offer.pickupStartsAt) < Date.parse(offer.endsAt)))
    return { state: "ended", label: "Время выдачи не указано" } as const;
  if (Date.parse(offer.endsAt) <= now)
    return { state: "ended", label: "Выдача завершена" } as const;
  if (offer.quantityLeft <= 0)
    return { state: "ended", label: "Порции закончились" } as const;
  const minutes = Math.ceil((Date.parse(offer.pickupStartsAt) - now) / 60_000);
  if (minutes > 60)
    return {
      state: "waiting",
      label: `Начало выдачи — ${pickupWindow(offer.pickupStartsAt, offer.endsAt, now).start}`,
    } as const;
  if (minutes > 0)
    return {
      state: "waiting",
      label: `Выдача начнётся через ${minutes} ${minutesWord(minutes)}`,
    } as const;
  return { state: "ready", label: "Можно забирать" } as const;
}
