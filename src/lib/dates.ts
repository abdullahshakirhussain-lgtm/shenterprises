// All dates on the site are shown in Sri Lanka time, whatever computer renders
// them. Railway's servers run on UTC, so a bare toLocaleString() printed times
// 5½ hours early (and the previous day for orders placed before 5:30am) on
// server-rendered pages, while browser-rendered pages showed local time.
const TZ = "Asia/Colombo";

/** "13 Oct 2026, 07:48" */
export function formatDateTime(d: Date | string | number) {
  return new Date(d).toLocaleString("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** "13 Oct 2026" */
export function formatDate(d: Date | string | number) {
  return new Date(d).toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
}

/** "13 Oct" */
export function formatDayMonth(d: Date | string | number) {
  return new Date(d).toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short" });
}
