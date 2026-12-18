// Rental dates are calendar days ("2026-12-14"), not moments in time.
// Each is stored as a Date at 00:00 UTC, so comparisons and day counts are
// exact and never shift with the server's or browser's time zone.
// Both ends are inclusive: 14 Dec -> 16 Dec is 3 rental days.

export const DAY_MS = 24 * 60 * 60 * 1000;

// The marketplace operates in India, so "today" means today in IST.
export const BUSINESS_TIME_ZONE = 'Asia/Kolkata';

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

// "2026-12-14" -> Date(2026-12-14T00:00:00Z), or null if malformed/impossible (e.g. 2026-02-30).
export function parseDateOnly(value) {
  if (typeof value !== 'string' || !DATE_ONLY_RE.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || toDateOnlyString(date) !== value) return null;
  return date;
}

export function toDateOnlyString(date) {
  return date.toISOString().slice(0, 10);
}

export function todayDateOnly(now = new Date()) {
  // en-CA formats as YYYY-MM-DD
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIME_ZONE }).format(now);
  return parseDateOnly(local);
}

export function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

const dayMonth = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// "14 Dec – 16 Dec", or "14 Dec" for a one-day rental (for notification text)
export function formatDateRange(start, end) {
  const a = dayMonth.format(start);
  const b = dayMonth.format(end);
  return a === b ? a : `${a} – ${b}`;
}

export function daysInclusive(start, end) {
  return Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
}
