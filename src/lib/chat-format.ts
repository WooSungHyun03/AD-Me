const seoul = { timeZone: "Asia/Seoul" } as const;
const day = new Intl.DateTimeFormat("ko-KR", { ...seoul, year: "numeric", month: "long", day: "numeric" });
const parts = new Intl.DateTimeFormat("en-US", { ...seoul, hour: "numeric", minute: "2-digit", hourCycle: "h23" });
// Built by hand so the 오전/오후 label does not depend on the runtime's locale data.
const clock = {
  format(date: Date) {
    const [h, m] = parts.format(date).split(":").map(Number);
    return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${String(m).padStart(2, "0")}`;
  },
};
const shortDay = new Intl.DateTimeFormat("ko-KR", { ...seoul, month: "long", day: "numeric" });

// List times: clock for today, month/day for earlier days (as in common messengers).
export function listTime(value: string | null | undefined, now = new Date()) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return day.format(date) === day.format(now) ? clock.format(date) : shortDay.format(date);
}
export const messageDay = (value: string) => day.format(new Date(value));
export const messageClock = (value: string) => clock.format(new Date(value));
