// Food, body weight and meal alerts: pure functions with no DOM or database
// access, so they can be tested directly. Energy is kcal, macros and amounts
// are grams, body weight is kg. Dates are 'YYYY-MM-DD' strings in local time.
import { dateKey, addDays, parseDateKey } from './logic.js';

// ---------- Meals ----------

export const MEALS = [
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'lunch', name: 'Lunch' },
  { id: 'dinner', name: 'Dinner' },
  { id: 'snack', name: 'Snacks' },
];

export function mealName(id) {
  return (MEALS.find((m) => m.id === id) ?? MEALS[3]).name;
}

// The meal a time of day most likely belongs to.
export function mealForTime(date = new Date()) {
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour >= 4 && hour < 11) return 'breakfast';
  if (hour >= 11.5 && hour < 16) return 'lunch';
  if (hour >= 17.5 && hour < 22.5) return 'dinner';
  return 'snack';
}

// ---------- Numbers ----------

const roundTo = (value, step) => Math.round(value / step) * step;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function formatKcal(kcal) {
  return Math.round(kcal).toLocaleString('en-GB');
}

export function formatWeight(kg) {
  return (Math.round(kg * 10) / 10).toFixed(1);
}

// Nearest quarter, written with fractions: 1.5 -> '1½', 0.25 -> '¼'.
export function formatQuantity(value) {
  const quarters = Math.max(1, Math.round(value * 4));
  const whole = Math.floor(quarters / 4);
  const part = ['', '¼', '½', '¾'][quarters % 4];
  return whole ? `${whole}${part}` : part;
}

// 1 -> '1 serving', 0.5 -> '½ serving', 1.5 -> '1½ servings'
export function formatServings(n) {
  return `${formatQuantity(n)} ${n > 1 ? 'servings' : 'serving'}`;
}

// +0.4 -> '+0.4', -1.25 -> '−1.3' (with a real minus sign), 0 -> '0.0'
export function formatSigned(n, digits = 1) {
  const fixed = Math.abs(n).toFixed(digits);
  if (Number(fixed) === 0) return Number(0).toFixed(digits);
  return `${n > 0 ? '+' : '−'}${fixed}`;
}

// ---------- Daily targets ----------

export const SEXES = [
  { id: 'male', name: 'Male' },
  { id: 'female', name: 'Female' },
];

export const ACTIVITY = [
  { id: 'low', name: 'Mostly sitting', detail: 'Desk job, little exercise', factor: 1.2 },
  { id: 'light', name: 'Lightly active', detail: 'Training 1–3 days a week', factor: 1.375 },
  { id: 'moderate', name: 'Active', detail: 'Training 3–5 days a week', factor: 1.55 },
  { id: 'high', name: 'Very active', detail: 'Hard training 6–7 days a week', factor: 1.725 },
  { id: 'extreme', name: 'Athlete', detail: 'Physical job plus daily training', factor: 1.9 },
];

export const AIMS = [
  { id: 'lose', name: 'Lose fat', detail: 'About 0.5 kg a week', change: -500 },
  { id: 'lose-slow', name: 'Lose slowly', detail: 'About 0.25 kg a week', change: -250 },
  { id: 'maintain', name: 'Stay the same', detail: 'Keep your weight steady', change: 0 },
  { id: 'gain-slow', name: 'Lean bulk', detail: 'About 0.25 kg a week', change: 250 },
  { id: 'gain', name: 'Bulk', detail: 'About 0.5 kg a week', change: 500 },
];

// Below these, a diet is hard to get enough nutrients from without supervision.
const MIN_CALORIES = { male: 1500, female: 1200 };

// Calories burned at rest (Mifflin-St Jeor).
export function restingCalories({ sex, kg, cm, age }) {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'female' ? -161 : 5);
}

export function validBody({ sex, kg, cm, age } = {}) {
  return (
    SEXES.some((s) => s.id === sex) &&
    Number.isFinite(kg) && kg >= 30 && kg <= 300 &&
    Number.isFinite(cm) && cm >= 120 && cm <= 230 &&
    Number.isFinite(age) && age >= 14 && age <= 100
  );
}

// Daily calories and macros for a body and aim, or null when the body is incomplete.
// Protein 1.8 g per kg (2.0 while losing, to keep muscle), fat a quarter of the
// calories, carbs the rest.
export function suggestTargets(body) {
  if (!validBody(body)) return null;
  const factor = (ACTIVITY.find((a) => a.id === body.activity) ?? ACTIVITY[2]).factor;
  const change = (AIMS.find((a) => a.id === body.aim) ?? AIMS[2]).change;
  const maintenance = restingCalories(body) * factor;
  const floor = MIN_CALORIES[body.sex];
  const raw = maintenance + change;
  const calories = roundTo(Math.max(floor, raw), 50);
  const protein = roundTo(Math.min(250, body.kg * (change < 0 ? 2 : 1.8)), 5);
  const fat = roundTo(Math.max(body.kg * 0.6, (calories * 0.25) / 9), 5);
  const carbs = Math.max(0, roundTo((calories - protein * 4 - fat * 9) / 4, 5));
  return { maintenance: roundTo(maintenance, 10), calories, protein, carbs, fat, floored: raw < floor };
}

// The day's targets: saved values, with any macro left empty filled in from
// the calories (and body weight for protein). null without a calorie goal.
export function dayTargets(nutrition, kg = null) {
  const calories = nutrition?.calories;
  if (!calories) return null;
  const protein = nutrition.protein ?? roundTo(kg ? Math.min(250, kg * 1.8) : (calories * 0.3) / 4, 5);
  const fat = nutrition.fat ?? roundTo((calories * 0.25) / 9, 5);
  const carbs = nutrition.carbs ?? Math.max(0, roundTo((calories - protein * 4 - fat * 9) / 4, 5));
  return { calories, protein, carbs, fat };
}

export const macroCalories = ({ protein = 0, carbs = 0, fat = 0 }) => protein * 4 + carbs * 4 + fat * 9;

// ---------- Food log ----------
// months[YYYY-MM].food[date][entryId] = { name, meal, kcal, protein, carbs, fat, servings, recipeId?, at }
// Nutrition values are per serving.

export function entryTotals(entry) {
  const n = entry.servings ?? 1;
  return {
    kcal: (entry.kcal ?? 0) * n,
    protein: (entry.protein ?? 0) * n,
    carbs: (entry.carbs ?? 0) * n,
    fat: (entry.fat ?? 0) * n,
  };
}

export function sumTotals(entries) {
  const total = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const entry of entries) {
    const t = entryTotals(entry);
    total.kcal += t.kcal;
    total.protein += t.protein;
    total.carbs += t.carbs;
    total.fat += t.fat;
  }
  return total;
}

// A day's entries, in the order they were added.
export function foodDay(months, date) {
  const day = months?.[date.slice(0, 7)]?.food?.[date] ?? {};
  return Object.entries(day)
    .filter(([, e]) => e && typeof e === 'object')
    .map(([id, e]) => ({ id, ...e }))
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
}

// Distinct foods logged before, most recent first, for adding again in one tap.
export function recentFoods(months, todayKey = dateKey(), limit = 30) {
  const days = [];
  for (const month of Object.values(months ?? {})) {
    for (const [date, day] of Object.entries(month?.food ?? {})) {
      if (date <= todayKey && day) days.push([date, day]);
    }
  }
  days.sort((a, b) => b[0].localeCompare(a[0]));
  const seen = new Map();
  for (const [, day] of days) {
    const entries = Object.values(day)
      .filter((e) => e && typeof e === 'object' && e.name)
      .sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
    for (const e of entries) {
      const key = e.name.toLowerCase();
      if (seen.has(key)) continue;
      const food = { name: e.name, kcal: e.kcal ?? 0, protein: e.protein ?? 0, carbs: e.carbs ?? 0, fat: e.fat ?? 0 };
      if (e.recipeId) food.recipeId = e.recipeId;
      seen.set(key, food);
      if (seen.size >= limit) return [...seen.values()];
    }
  }
  return [...seen.values()];
}

// ---------- Body weight ----------
// months[YYYY-MM].weights[date] = kg

export function weightSeries(months) {
  const list = [];
  for (const month of Object.values(months ?? {})) {
    for (const [date, kg] of Object.entries(month?.weights ?? {})) {
      if (typeof kg === 'number' && Number.isFinite(kg)) list.push({ date, kg });
    }
  }
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

const daysBetween = (a, b) => Math.round((parseDateKey(b) - parseDateKey(a)) / 86400e3);

// Change in kg per week from a straight line through the last `days` days of
// weigh-ins. null with fewer than 3 weigh-ins or less than a week between them.
export function weightTrend(series, todayKey = dateKey(), days = 28) {
  const from = addDays(todayKey, -days);
  const points = series.filter((p) => p.date > from && p.date <= todayKey);
  if (points.length < 3) return null;
  const xs = points.map((p) => daysBetween(points[0].date, p.date));
  if (xs[xs.length - 1] < 7) return null;
  const n = points.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = points.reduce((a, p) => a + p.kg, 0) / n;
  let num = 0;
  let den = 0;
  points.forEach((p, i) => {
    num += (xs[i] - mx) * (p.kg - my);
    den += (xs[i] - mx) ** 2;
  });
  return den ? Math.round((num / den) * 7 * 100) / 100 : null;
}

// Latest weight minus the weight about `days` ago (the last weigh-in on or
// before then, or the first one after it). null with fewer than 2 weigh-ins.
export function weightChange(series, todayKey = dateKey(), days = 30) {
  if (series.length < 2) return null;
  const latest = series[series.length - 1];
  const cutoff = addDays(todayKey, -days);
  const before = series.filter((p) => p.date <= cutoff).pop() ?? series[0];
  if (before === latest) return null;
  return { kg: Math.round((latest.kg - before.kg) * 10) / 10, since: before.date };
}

// Where you stand against a weight goal.
//   toGo: kg still to change (negative = to lose)
//   progress: 0..1 of the way from the start weight to the goal
//   perWeekNeeded: kg a week needed to reach the goal by goalDate
//   eta: date the goal is reached at the current trend, or null
export function goalSummary({ current, goal, start = null, goalDate = null, trend = null, todayKey = dateKey() }) {
  if (current == null || goal == null) return null;
  const toGo = Math.round((goal - current) * 10) / 10;
  const from = start ?? current;
  const direction = Math.sign(goal - from);
  const reached = direction < 0 ? current <= goal : direction > 0 ? current >= goal : Math.abs(toGo) < 0.3;
  const progress = reached ? 1 : from === goal ? 0 : clamp((from - current) / (from - goal), 0, 1);
  let weeksLeft = null;
  let perWeekNeeded = null;
  if (goalDate && goalDate > todayKey && !reached) {
    weeksLeft = daysBetween(todayKey, goalDate) / 7;
    perWeekNeeded = Math.round((toGo / weeksLeft) * 100) / 100;
  }
  let eta = null;
  if (!reached && trend && Math.sign(trend) === Math.sign(toGo) && Math.abs(trend) >= 0.05) {
    const days = Math.round((toGo / trend) * 7);
    if (days <= 730) eta = addDays(todayKey, days);
  }
  return { toGo, progress, reached, weeksLeft, perWeekNeeded, eta };
}

// ---------- Recipes ----------
// An ingredient is [quantity, unit, name]. The name may give singular and plural
// forms as 'egg|eggs'. Quantity null means "to taste" (no amount shown).

const METRIC = new Set(['g', 'ml']);

// Rounds a scaled amount to something you can measure.
function measure(value, unit) {
  if (METRIC.has(unit)) {
    const step = value < 10 ? 0.5 : value < 30 ? 1 : value < 100 ? 5 : value < 500 ? 10 : 25;
    return String(roundTo(value, step));
  }
  return formatQuantity(value);
}

// Spoon sizes written out, for people who don't know 'tbsp'.
const UNIT_WORDS = { tbsp: ['tablespoon', 'tablespoons'], tsp: ['teaspoon', 'teaspoons'] };

// { amount: '50 g', name: 'rolled oats' } for a recipe scaled by `factor`.
// With `long`, spoons are written in full: '1½ tablespoons'.
export function ingredientText([qty, unit, name], factor = 1, { long = false } = {}) {
  const [one, many = one] = String(name).split('|');
  if (qty === null || qty === undefined) return { amount: '', name: one };
  const value = qty * factor;
  const number = METRIC.has(unit) && factor === 1 ? String(qty) : measure(value, unit);
  // More than one once rounded to a quarter: 1.1 shows as '1', so it stays singular.
  const several = Math.round(value * 4) > 4;
  const unitText = long && UNIT_WORDS[unit] ? UNIT_WORDS[unit][several ? 1 : 0] : unit;
  const plural = !unit && several;
  return { amount: [number, unitText].filter(Boolean).join(' '), name: plural ? many : one };
}

// A recipe step split into parts for display. '{2}' becomes ingredient 2's
// amount and name, scaled, as { amount: '1 tablespoon olive oil' } so the view
// can make it stand out. '{2:it}' becomes 'it' or 'them' to match how many of
// ingredient 2 there are ("Peel 2 onions. Cut them..."). '{#16}' becomes 16
// scaled to the servings, at least 1 (for "make 16 balls"). The rest is text.
export function stepParts(text, ingredients, factor = 1) {
  return String(text)
    .split(/(\{#?\d+(?::it)?\})/)
    .filter(Boolean)
    .map((part) => {
      const ref = /^\{(\d+)\}$/.exec(part);
      if (ref && ingredients[Number(ref[1])]) {
        const { amount, name } = ingredientText(ingredients[Number(ref[1])], factor, { long: true });
        return { amount: [amount, name].filter(Boolean).join(' ') };
      }
      const pronoun = /^\{(\d+):it\}$/.exec(part);
      if (pronoun && ingredients[Number(pronoun[1])]) {
        const qty = ingredients[Number(pronoun[1])][0] ?? 1;
        return Math.round(qty * factor * 4) > 4 ? 'them' : 'it';
      }
      const count = /^\{#(\d+)\}$/.exec(part);
      if (count) return String(Math.max(1, Math.round(Number(count[1]) * factor)));
      return part;
    });
}

// Which measuring notes a recipe needs: spoons, scale (g) and jug (ml).
export function measuresUsed(ingredients) {
  const units = new Set(ingredients.filter((i) => i[0] !== null).map((i) => i[1]));
  return { spoons: units.has('tbsp') || units.has('tsp'), grams: units.has('g'), millilitres: units.has('ml') };
}

// ---------- Meal alerts ----------
// profile.reminders[id] = { time: 'HH:MM', what, recipeId?, meal, days: [0-6, Sunday first], on }

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

// '08:30' -> 510 minutes after midnight, or null.
export function parseTime(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? '').trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatTime(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

// [0..6] -> 'Every day', 'Sun–Thu' or 'Mon, Wed, Fri'.
export function describeDays(days) {
  const set = [...new Set(days ?? [])].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
  if (set.length === 7) return 'Every day';
  if (!set.length) return 'Never';
  const run = set.every((d, i) => i === 0 || d === set[i - 1] + 1);
  if (run && set.length >= 3) return `${WEEKDAYS[set[0]]}–${WEEKDAYS[set[set.length - 1]]}`;
  return set.map((d) => WEEKDAYS[d]).join(', ');
}

// Every time an alert goes off after `from` and up to and including `to`, oldest first.
export function alertTimes(reminders, from, to) {
  const out = [];
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (; day <= to; day.setDate(day.getDate() + 1)) {
    for (const reminder of reminders) {
      if (!reminder.on || !reminder.days?.includes(day.getDay())) continue;
      const minutes = parseTime(reminder.time);
      if (minutes === null) continue;
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minutes / 60), minutes % 60);
      if (at > from && at <= to) out.push({ reminder, at });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

// The next alert after `now` within a week, or null.
export function nextAlert(reminders, now = new Date()) {
  const end = new Date(now);
  end.setDate(end.getDate() + 8);
  return alertTimes(reminders, now, end)[0] ?? null;
}

// The most recent alert in the last `minutes` minutes, or null.
export function recentAlert(reminders, now = new Date(), minutes = 60) {
  const from = new Date(now.getTime() - minutes * 60000);
  return alertTimes(reminders, from, now).pop() ?? null;
}

// ---------- Calendar file ----------
// Meal alerts as repeating calendar events with an alarm, so the phone's calendar
// can alert even when Gym Log is closed. describe(reminder) -> { title, body }.

const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const icsText = (text) =>
  String(text).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

// Lines longer than 75 bytes continue on the next line after a space.
function foldLine(line) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

export function alertsCalendar(reminders, describe, now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gym Log//Meal alerts//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const reminder of reminders) {
    const minutes = parseTime(reminder.time);
    const days = [...new Set(reminder.days ?? [])].sort((a, b) => a - b);
    if (!reminder.on || minutes === null || !days.length) continue;
    // Start on the first day the alert repeats on, from today.
    let start = dateKey(now);
    while (!days.includes(parseDateKey(start).getDay())) start = addDays(start, 1);
    const { title, body } = describe(reminder);
    const rule = days.length === 7 ? 'FREQ=DAILY' : `FREQ=WEEKLY;BYDAY=${days.map((d) => ICS_DAYS[d]).join(',')}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:meal-${reminder.id}@gym-log`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start.replace(/-/g, '')}T${formatTime(minutes).replace(':', '')}00`,
      'DURATION:PT15M',
      `RRULE:${rule}`,
      `SUMMARY:${icsText(title)}`,
      body ? `DESCRIPTION:${icsText(body)}` : null,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsText(title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.filter(Boolean).map(foldLine).join('\r\n')}\r\n`;
}
