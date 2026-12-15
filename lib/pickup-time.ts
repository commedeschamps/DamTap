const timeZone = "Asia/Almaty";
const calendarFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  timeZone,
  day: "numeric",
  month: "long",
});
const timeFormat = new Intl.DateTimeFormat("ru-RU", {
  timeZone,
  hour: "2-digit",
  minute: "2-digit",
});
const clockFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function nextAstanaMidnight(now: number) {
  const [hours, minutes, seconds] = clockFormat
    .format(now)
    .split(":")
    .map(Number);
  return (
    now +
    86_400_000 -
    ((hours * 3600 + minutes * 60 + seconds) * 1000 + (now % 1000))
  );
}

export function pickupDay(value: string, now: number) {
  const day = calendarFormat.format(new Date(value));
  if (day === calendarFormat.format(now)) return "сегодня";
  if (day === calendarFormat.format(nextAstanaMidnight(now))) return "завтра";
  return dateFormat.format(new Date(value));
}

export function pickupWindow(startsAt: string, endsAt: string, now: number) {
  const startDay = pickupDay(startsAt, now);
  const endDay = pickupDay(endsAt, now);
  return {
    start: `${startDay}, ${timeFormat.format(new Date(startsAt))}`,
    end: `${startDay === endDay ? "" : `${endDay}, `}${timeFormat.format(new Date(endsAt))}`,
  };
}

export function pickupLabel(start: string, end: string, now: number) {
  const from = Date.parse(start);
  const until = Date.parse(end);
  if (![from, until, now].every(Number.isFinite) || from >= until)
    return "Время выдачи не указано";
  if (until <= now) return "Предложение завершено";
  if (from > now) {
    const window = pickupWindow(start, end, now);
    return `Забрать ${window.start} – ${window.end}`;
  }
  const minutes = Math.ceil((until - now) / 60_000);
  const deadline = `${pickupDay(end, now)} до ${timeFormat.format(until)}`;
  return minutes <= 60
    ? `До ${timeFormat.format(until)} · осталось ${minutes} мин`
    : `Забрать ${deadline}`;
}
