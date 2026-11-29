// Pure functions with no DOM or database access, so they can be tested directly.
// All dates are the device's local time, stored as 'YYYY-MM-DD' strings.

const pad = (n) => String(n).padStart(2, '0');

export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function monthKey(dateKeyOrDate = new Date()) {
  const key = typeof dateKeyOrDate === 'string' ? dateKeyOrDate : dateKey(dateKeyOrDate);
  return key.slice(0, 7);
}

// Parses 'YYYY-MM-DD' as local midnight (new Date('YYYY-MM-DD') would be UTC).
export function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatLongDate(key) {
  return parseDateKey(key).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

// Short random id for workouts, days and exercises.
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
}
