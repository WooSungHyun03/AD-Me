/** Stable Seoul date output for server and browser rendering across ICU locales. */
export function formatKoreanDateTime(value: string | Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  const hour24 = Number(part("hour"));
  const meridiem = hour24 < 12 ? "오전" : "오후";
  const hour12 = hour24 % 12 || 12;
  const month = Number(part("month"));
  const day = Number(part("day"));
  return `${part("year")}. ${month}. ${day}. ${meridiem} ${hour12}:${part("minute")}:${part("second")}`;
}
