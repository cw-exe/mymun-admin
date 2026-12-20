import { formatInTimeZone, toZonedTime, fromZonedTime } from "date-fns-tz";
import { addDays, differenceInCalendarDays } from "date-fns";
import { KL_TZ } from "@/lib/constants/timezone";

/** YYYY-MM-DD calendar date, as a string, with no timezone. */
export type CalendarDate = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * True iff `s` is a syntactically- AND semantically-valid YYYY-MM-DD. We reject
 * strings like "2027-13-13" or "2027-02-30" by round-tripping through UTC.
 */
export function isCalendarDate(s: unknown): s is CalendarDate {
  if (typeof s !== "string") return false;
  const m = s.match(ISO_DATE);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, mo - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === mo - 1 &&
    check.getUTCDate() === d
  );
}

/**
 * Parse a calendar date string to a UTC Date. All intra-day arithmetic in
 * this module runs on UTC so that TZ of the test runner / server doesn't
 * leak into week-boundary computations.
 */
function parseUTC(date: CalendarDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function formatUTC(d: Date): CalendarDate {
  return formatInTimeZone(d, "UTC", "yyyy-MM-dd");
}

/** Today's calendar date in Asia/Kuala_Lumpur. */
export function todayKL(now: Date = new Date()): CalendarDate {
  return formatInTimeZone(now, KL_TZ, "yyyy-MM-dd");
}

/** Monday of the week that contains the given calendar date. ISO week start = Monday. */
export function weekMonday(date: CalendarDate): CalendarDate {
  const d = parseUTC(date);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const offset = day === 0 ? -6 : 1 - day;
  return formatUTC(addDays(d, offset));
}

/** Sunday end of the week that contains the given calendar date. */
export function weekSunday(date: CalendarDate): CalendarDate {
  const mon = parseUTC(weekMonday(date));
  return formatUTC(addDays(mon, 6));
}

/** Days from `from` to `to`, inclusive of both endpoints. */
export function inclusiveDaysBetween(from: CalendarDate, to: CalendarDate): number {
  return differenceInCalendarDays(parseUTC(to), parseUTC(from)) + 1;
}

/** True if `due` is strictly before `asOf`. Open tasks with such a due date are overdue. */
export function isOverdue(due: CalendarDate | null | undefined, asOf: CalendarDate): boolean {
  if (!due || !isCalendarDate(due)) return false;
  return parseUTC(due) < parseUTC(asOf);
}

/** True if `due` is within [asOf, asOf+6] inclusive — "due soon" per brief. */
export function isDueSoon(due: CalendarDate | null | undefined, asOf: CalendarDate): boolean {
  if (!due || !isCalendarDate(due)) return false;
  const d = parseUTC(due);
  const a = parseUTC(asOf);
  const window = addDays(a, 7);
  return d >= a && d < window;
}

/**
 * Convert a Google Sheets / Excel serial date to a calendar date.
 * Modern 1900-based system: 1899-12-30 is day 0 (which absorbs the historic
 * "1900 leap year" bug for dates from 1900-03-01 onwards).
 */
export function serialToCalendarDate(serial: number): CalendarDate | null {
  if (!Number.isFinite(serial)) return null;
  if (serial < 1 || serial > 2958465) return null; // upper bound: 9999-12-31
  const days = Math.floor(serial);
  const epoch = Date.UTC(1899, 11, 30);
  return formatUTC(new Date(epoch + days * 86400000));
}

export function calendarDateToSerial(date: CalendarDate): number | null {
  if (!isCalendarDate(date)) return null;
  const epoch = Date.UTC(1899, 11, 30);
  return Math.round((parseUTC(date).getTime() - epoch) / 86400000);
}

/**
 * Coerce a raw cell value to a calendar date. Accepts serials, "YYYY-MM-DD",
 * "DD/MM/YYYY" and Date objects. Returns null for empty, "n.a." or invalid.
 */
export function cellToCalendarDate(value: unknown): CalendarDate | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return formatUTC(value);
  }
  if (typeof value === "number") return serialToCalendarDate(value);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === "n.a." || lower === "n/a") return null;
  if (ISO_DATE.test(trimmed) && isCalendarDate(trimmed)) return trimmed;
  const dmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    const iso = `${yyyy}-${mm!.padStart(2, "0")}-${dd!.padStart(2, "0")}`;
    return isCalendarDate(iso) ? iso : null;
  }
  const n = Number(trimmed);
  if (Number.isFinite(n)) return serialToCalendarDate(n);
  return null;
}

export { KL_TZ, toZonedTime, fromZonedTime };
