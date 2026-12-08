// All formatting pins an explicit time zone instead of relying on the
// process's local one: the Docker image runs in UTC, so a bare
// Intl.DateTimeFormat would show audit timestamps 5 hours behind Kazakhstan
// time on the server while looking correct on a developer's machine.

/** Time zone used for timestamps shown to users (Kazakhstan, UTC+5). */
export const APP_TIME_ZONE = "Asia/Almaty";
const APP_UTC_OFFSET = "+05:00";

const DAY_MS = 24 * 60 * 60 * 1000;

const dateOnlyFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

const timestampDateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: APP_TIME_ZONE,
});

const timestampFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: APP_TIME_ZONE,
});

/**
 * Calendar-date fields (effectiveFrom, reviewDueAt) are stored as UTC
 * midnight of the picked day, so they're formatted in UTC - formatting them
 * in any zone west of UTC would show the previous day.
 */
export function formatDate(date: Date): string {
  return dateOnlyFormat.format(date);
}

/** The calendar day of a moment in time (createdAt, updatedAt...), in Kazakhstan time. */
export function formatTimestampDate(date: Date): string {
  return timestampDateFormat.format(date);
}

/** Full date and time of a moment, in Kazakhstan time. */
export function formatDateTime(date: Date): string {
  return timestampFormat.format(date);
}

/** "YYYY-MM-DD" (an <input type="date"> value) -> UTC midnight of that day, or null if empty/invalid. */
export function parseDateOnly(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Inverse of parseDateOnly, for prefilling an <input type="date">. */
export function toDateInputValue(date: Date | null | undefined): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

/** Start/end of a calendar day as seen in Kazakhstan, for "from"/"to" filters on timestamps. */
export function startOfAppDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000${APP_UTC_OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function endOfAppDay(value: string): Date | null {
  const start = startOfAppDay(value);
  return start ? new Date(start.getTime() + DAY_MS - 1) : null;
}

/** 1536000 -> "1,5 МБ" */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  const units = ["КБ", "МБ", "ГБ"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString("ru-RU", { maximumFractionDigits: value < 10 ? 1 : 0 })} ${units[unit]}`;
}

/** Russian plural form: pluralRu(3, ["запись", "записи", "записей"]) -> "записи". */
export function pluralRu(n: number, forms: [one: string, few: string, many: string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

export { DAY_MS };
