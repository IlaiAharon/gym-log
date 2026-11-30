// When a meal alert next goes off, in the alert owner's time zone, and the push
// message for it. Plain JavaScript with no Node or Firebase imports, so the app's
// browser tests (tests/repo.test.js) can check it too.

const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function validTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

// The wall-clock date and time at `date` in `timeZone`.
export function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    weekday: 'short',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return {
    year: Number(get('year')),
    month: Number(get('month')), // 1-12
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    second: Number(get('second')),
    weekday: WEEKDAY[get('weekday')],
  };
}

// Minutes the zone is ahead of UTC at `date` (Jerusalem in winter: 120).
function offsetMinutes(date, timeZone) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

// The instant when the clock in `timeZone` shows this date and time.
// (month is 0-11, like Date.)
export function zonedTimeToUtc(year, month, day, hour, minute, timeZone) {
  const wall = Date.UTC(year, month, day, hour, minute);
  let guess = wall;
  for (let i = 0; i < 3; i += 1) guess = wall - offsetMinutes(new Date(guess), timeZone) * 60000;
  return new Date(guess);
}

// The first time strictly after `after` that the alert goes off, or null when it
// never repeats (no days: a one-off message such as a test).
//   alert: { time: 'HH:MM', days: [0-6, Sunday first], timeZone: 'Asia/Jerusalem' }
export function nextOccurrence(alert, after = new Date()) {
  const match = /^(\d{2}):(\d{2})$/.exec(alert?.time ?? '');
  const days = Array.isArray(alert?.days) ? alert.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
  if (!match || !days.length) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  const timeZone = validTimeZone(alert.timeZone) ? alert.timeZone : 'UTC';
  const today = zonedParts(after, timeZone);
  for (let i = 0; i <= 7; i += 1) {
    const date = new Date(Date.UTC(today.year, today.month - 1, today.day + i));
    if (!days.includes(date.getUTCDay())) continue;
    const at = zonedTimeToUtc(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute, timeZone);
    if (at > after) return at;
  }
  return null;
}

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

// What the service worker (sw.js) shows. Text comes from the user's own app.
export function alertPayload(alertId, alert) {
  const hash = typeof alert?.hash === 'string' && /^#\/[\w/-]*$/.test(alert.hash) ? alert.hash : '#/food';
  return {
    title: text(alert?.title, 120) || 'Time to eat',
    body: text(alert?.body, 240),
    hash,
    tag: `meal-${String(alertId).slice(0, 40)}`,
  };
}
