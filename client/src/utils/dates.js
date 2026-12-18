// Calendar-day helpers working on "YYYY-MM-DD" strings, mirroring the server's
// utils/dates.js. Strings compare correctly with < and >, and doing maths in
// UTC means daylight-saving or time-zone shifts can never move a date.

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_RENTAL_DAYS = 180; // keep in sync with server booking.validators.js

const toUtc = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms) => new Date(ms).toISOString().slice(0, 10);

// Today in India (the server uses the same zone for "today").
export function todayKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export function addDaysKey(key, days) {
  return fromUtc(toUtc(key) + days * DAY_MS);
}

export function daysInclusive(startKey, endKey) {
  return Math.round((toUtc(endKey) - toUtc(startKey)) / DAY_MS) + 1;
}

// Calendar grid helpers
export function monthKey(key) {
  return key.slice(0, 7); // "2026-12"
}

export function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

// Day keys for a month view, padded with nulls so weeks start on Monday.
export function monthGrid(month) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const cells = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  return cells;
}

const longFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function formatDayKey(key) {
  return longFmt.format(new Date(toUtc(key)));
}

export function formatMonth(month) {
  return monthFmt.format(new Date(toUtc(`${month}-01`)));
}

// "14 Dec – 16 Dec"  /  "14 Dec" for a single day
export function formatRange(startKey, endKey) {
  return startKey === endKey ? formatDayKey(startKey) : `${formatDayKey(startKey)} – ${formatDayKey(endKey)}`;
}
