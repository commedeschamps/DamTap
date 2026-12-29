import type { Reservation } from "@/lib/api";

export function isActive(item: Reservation, now: number) {
  return item.status === "ACTIVE" && Date.parse(item.endsAt) > now;
}

export function reservationLabel(item: Reservation, now: number) {
  if (item.status === "ACTIVE" && !isActive(item, now))
    return "Срок выдачи истёк";
  const labels = {
    ACTIVE: "Подтверждено",
    CANCELLED: "Отменено",
    PICKED_UP: "Получено",
    EXPIRED: "Срок выдачи истёк",
    NO_SHOW: "Заказ не забрали",
  };
  return item.status ? labels[item.status] : "Статус недоступен";
}

const pickupTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Almaty",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
export function pickupWindow(item: Reservation) {
  return pickupTime.formatRange(
    new Date(item.pickupStartsAt),
    new Date(item.endsAt),
  );
}
