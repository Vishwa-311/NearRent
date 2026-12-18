const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

// 1500 -> "₹1,500"
export function formatPrice(amount) {
  return inr.format(amount ?? 0);
}

// 0.8 -> "0.8 km away"
export function formatDistance(km) {
  if (typeof km !== 'number' || !Number.isFinite(km)) return '';
  return `${km.toFixed(1)} km away`;
}

// "Priya Sharma" -> "Priya"
export function firstName(fullName) {
  return fullName.split(' ')[0];
}

// "2026-12-13T..." -> "13 Dec 2026"
export function formatDate(value) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatMonthYear(value) {
  return new Date(value).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const UNITS = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

// "just now", "5 minutes ago", "yesterday", older than a week -> "13 Dec 2026"
export function timeAgo(value, now = Date.now()) {
  const seconds = Math.round((new Date(value).getTime() - now) / 1000); // negative = past
  if (Math.abs(seconds) < 60) return 'just now';
  if (Math.abs(seconds) >= 7 * 86_400) return formatDate(value);
  const [unit, size] = UNITS.find(([, s]) => Math.abs(seconds) >= s);
  return relative.format(Math.round(seconds / size), unit);
}

export const CONDITION_LABELS = {
  new: 'New',
  'like-new': 'Like new',
  good: 'Good',
  fair: 'Fair',
};
