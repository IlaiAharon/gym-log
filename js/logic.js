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

// The app's text is English, so dates are too, whatever the phone's language.
const DATE_LOCALE = 'en-GB';

export function formatLongDate(key) {
  return parseDateKey(key).toLocaleDateString(DATE_LOCALE, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function addDays(key, days) {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

export function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function formatShortDate(key) {
  return parseDateKey(key).toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatDayMonth(key) {
  return parseDateKey(key).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' });
}

// ---------- Day colours (no red or green: those mean worse and better) ----------
// Muted, so they tag a day without competing with violet ("now"), and mid-tone
// or darker, so phone-wide dark modes don't flip them (see app.css). The ids
// are what's stored; the shades can change freely.

export const DAY_COLORS = [
  { id: 'yellow', name: 'Gold', bg: '#a8904e', fg: '#fff' },
  { id: 'blue', name: 'Blue', bg: '#5874b8', fg: '#fff' },
  { id: 'silver', name: 'Slate', bg: '#737b88', fg: '#fff' },
  { id: 'violet', name: 'Purple', bg: '#8a6db5', fg: '#fff' },
  { id: 'orange', name: 'Orange', bg: '#b87450', fg: '#fff' },
  { id: 'teal', name: 'Teal', bg: '#4c938b', fg: '#fff' },
];

export function dayColor(id, fallbackIndex = 0) {
  return DAY_COLORS.find((c) => c.id === id) ?? DAY_COLORS[Math.abs(fallbackIndex) % DAY_COLORS.length];
}

// First colour no day uses yet; once all are used, cycle.
export function nextDayColor(days) {
  const used = new Set(days.map((d) => d.color));
  return (DAY_COLORS.find((c) => !used.has(c.id)) ?? DAY_COLORS[days.length % DAY_COLORS.length]).id;
}

// ---------- This week (weeks start on Sunday) ----------

export function weekSummary(workouts, todayKey = dateKey()) {
  const today = parseDateKey(todayKey);
  const sunday = addDays(todayKey, -today.getDay());
  const done = workouts.filter((w) => w.status === 'done');
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = addDays(sunday, i);
    return { key, gym: done.some((w) => w.date === key), isToday: key === todayKey, isFuture: key > todayKey };
  });
  const saturday = days[6].key;
  return { days, count: done.filter((w) => w.date >= sunday && w.date <= saturday).length };
}

// Short random id for workouts, days and exercises.
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
}

// ---------- Numbers ----------

export const MAX_REPS = 999;
export const MAX_KG = 9999;

// Accepts digits only. Returns null for empty or invalid input.
export function parseReps(text) {
  const t = String(text).trim();
  if (!/^\d+$/.test(t)) return null;
  return Math.min(MAX_REPS, Number(t));
}

// Accepts '82.5' and '82,5' (some Android keyboards show a comma).
export function parseKg(text) {
  const t = String(text).trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return null;
  return Math.min(MAX_KG, Math.round(Number(t) * 100) / 100);
}

export function formatKg(kg) {
  return String(Math.round(Number(kg) * 100) / 100);
}

export function cleanName(text, max = 40) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

// ---------- Workouts ----------

const timeOf = (w) => w.finishedAt ?? w.startedAt ?? 0;

// Every workout across all month documents, newest first.
export function allWorkouts(months) {
  const list = [];
  for (const month of Object.values(months ?? {})) {
    for (const workout of Object.values(month?.workouts ?? {})) list.push(workout);
  }
  return list.sort((a, b) => b.date.localeCompare(a.date) || timeOf(b) - timeOf(a));
}

// The day after the one most recently finished, wrapping around the split.
export function suggestNextDay(days, workouts) {
  if (!days.length) return null;
  const last = workouts.find((w) => w.status === 'done' && days.some((d) => d.id === w.dayId));
  if (!last) return days[0];
  const index = days.findIndex((d) => d.id === last.dayId);
  return days[(index + 1) % days.length];
}

// Done sets from the most recent finished workout with this exercise, on or
// before `onOrBefore` (a date key), skipping the workout being edited.
export function lastPerformance(workouts, exId, { excludeId = null, onOrBefore = null } = {}) {
  for (const w of workouts) {
    if (w.id === excludeId || w.status !== 'done') continue;
    if (onOrBefore && w.date > onOrBefore) continue;
    const ex = w.exercises?.find((e) => e.exId === exId && e.sets.some((s) => s.done));
    if (ex) {
      return {
        workoutId: w.id,
        date: w.date,
        sets: ex.sets.filter((s) => s.done).map((s) => ({ reps: s.reps, kg: s.kg })),
      };
    }
  }
  return null;
}

// New sets for an exercise: `count` sets, values from last time where possible,
// otherwise from the split target, otherwise 8 reps at 0 kg.
export function prefillSets(count, target, last) {
  const n = Math.max(1, count || last?.sets.length || 3);
  return Array.from({ length: n }, (_, i) => {
    const source = last?.sets[i] ?? last?.sets[last.sets.length - 1] ?? target ?? { reps: 8, kg: 0 };
    return { reps: source.reps, kg: source.kg, done: false };
  });
}

// A split target from what was done in a workout: the number of sets in it,
// and the heaviest done set (most reps at that weight). Null with nothing done.
export function targetFromSets(sets) {
  let top = null;
  for (const s of sets ?? []) {
    if (!s.done) continue;
    if (!top || s.kg > top.kg || (s.kg === top.kg && s.reps > top.reps)) top = s;
  }
  return top ? { sets: sets.length, reps: top.reps, kg: top.kg } : null;
}

// Heavier is better; at equal weight, more reps is better.
export function compareSet(current, previous) {
  if (!current || !previous) return null;
  if (current.kg !== previous.kg) return current.kg > previous.kg ? 'better' : 'worse';
  if (current.reps !== previous.reps) return current.reps > previous.reps ? 'better' : 'worse';
  return 'same';
}

// How a set differs from last time, in words: '+2.5 kg', '−1 rep', 'Same'.
export function describeChange(current, previous) {
  const result = compareSet(current, previous);
  if (!result) return null;
  const kg = Math.round((current.kg - previous.kg) * 100) / 100;
  const reps = current.reps - previous.reps;
  let text = 'Same';
  if (kg !== 0) text = `${kg > 0 ? '+' : '−'}${formatKg(Math.abs(kg))} kg`;
  else if (reps !== 0) text = `${reps > 0 ? '+' : '−'}${Math.abs(reps)} ${Math.abs(reps) === 1 ? 'rep' : 'reps'}`;
  const spoken = { better: 'Better than last time', same: 'Same as last time', worse: 'Less than last time' }[result];
  return { result, text, spoken: `${spoken}: ${text === 'Same' ? 'same weight and reps' : text}` };
}

export function countSets(workout) {
  let done = 0;
  let total = 0;
  for (const ex of workout.exercises ?? []) {
    for (const set of ex.sets) {
      total += 1;
      if (set.done) done += 1;
    }
  }
  return { done, total };
}

// Moves an item in a copy of the array. Returns the same array if the move is out of range.
export function moveItem(list, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}
