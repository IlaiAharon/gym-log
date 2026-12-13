// Profile statistics: pure functions with no DOM or database access, so they
// can be tested directly. Only sets marked done, in finished workouts, count.
import { addDays, parseDateKey, dateKey, compareSet } from './logic.js';

// ---------- Body parts ----------

// Radar order: Chest at the top, then clockwise.
export const BODY_PARTS = [
  { id: 'chest', name: 'Chest' },
  { id: 'back', name: 'Back' },
  { id: 'shoulders', name: 'Shoulders' },
  { id: 'arms', name: 'Arms' },
  { id: 'legs', name: 'Legs' },
  { id: 'core', name: 'Core' },
];
export const PART_IDS = BODY_PARTS.map((p) => p.id);
export const partName = (id) => BODY_PARTS.find((p) => p.id === id)?.name ?? '';

// First matching rule wins, so the specific ones come first.
const PART_RULES = [
  [/\b(leg|knee)s? raises?\b|hanging|plank|crunch|\babs?\b|core|sit ?ups?|russian twist|rollout|ab wheel|hollow|\bv ?ups?\b|oblique|wood ?chop|pallof|dead ?bug|mountain climber|toes to bar/, 'core'],
  [/romanian|\brdl\b|stiff ?leg|good morning/, 'legs', ['back']],
  [/deadlift|rack pull/, 'back', ['legs']],
  [/squat|lunge|leg press|leg extension|leg curl|hamstring|nordic|\bcalf\b|calves|step ?ups?|hip thrust|glute|bridge|\bquads?\b|adductor|abductor|sissy|\blegs?\b/, 'legs'],
  [/chest supported|seal row/, 'back', ['arms']],
  [/close ?grip (bench|press)/, 'arms', ['chest']],
  [/skull|tricep|pushdown|push ?down|kickback|french press|\bjm press/, 'arms'],
  [/chest dips?/, 'chest', ['arms', 'shoulders']],
  [/\bdips?\b/, 'arms', ['chest', 'shoulders']],
  [/upright row|rear delt|reverse fl(y|ies|yes)|face ?pull|lateral|side raise|front raise|\blat raise|\by ?raise|\bdelts?\b/, 'shoulders'],
  [/curl|bicep|preacher|forearm|wrist|\barms?\b/, 'arms'],
  [/shoulder|overhead|military|arnold|\bohp\b|push press/, 'shoulders', ['arms']],
  [/\bfl(y|ies|yes)\b|pec deck|crossover|cable cross/, 'chest', ['shoulders']],
  [/bench|chest|\bpecs?\b|push ?ups?|press ?ups?|incline|decline/, 'chest', ['arms', 'shoulders']],
  [/shrug|back extension|hyperextension|superman/, 'back'],
  [/\brows?\b|rowing|pull ?ups?|chin ?ups?|\blats?\b|pull ?down|pullover|t ?bar|\bback\b/, 'back', ['arms']],
  [/\bpress\b/, 'shoulders', ['arms']],
];

// 'Bench press' -> { primary: 'chest', secondary: ['arms', 'shoulders'] }; unknown -> { primary: null, secondary: [] }.
export function guessBodyParts(name) {
  const text = ` ${String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  for (const [pattern, primary, secondary = []] of PART_RULES) {
    if (pattern.test(text)) return { primary, secondary: [...secondary] };
  }
  return { primary: null, secondary: [] };
}

// Body parts for a logged exercise: from the catalog (the user may have fixed them), else guessed.
function partsFor(exercise, catalog) {
  const entry = catalog?.[exercise.exId];
  if (entry && entry.primary !== undefined) return { primary: entry.primary ?? null, secondary: entry.secondary ?? [] };
  return guessBodyParts(entry?.name ?? exercise.name);
}

// ---------- Split balance ----------

// Weekly sets per muscle that most people grow well on.
export const WEEKLY_SETS = { low: 10, high: 20 };

// Planned sets per body part in a week of the split: a set counts fully for
// the main muscle and half for each helper. Days rotate, so with 3 days and 4
// workouts a week each day comes round 4/3 times.
// -> [{ id, name, sets, level: 'low' | 'ok' | 'high' }] in BODY_PARTS order.
export function splitBalance(days, catalog, perWeek) {
  const totals = Object.fromEntries(PART_IDS.map((id) => [id, 0]));
  const rounds = days.length ? Math.max(1, perWeek) / days.length : 0;
  for (const day of days) {
    for (const target of day.exercises ?? []) {
      const { primary, secondary } = partsFor(target, catalog);
      if (!primary) continue;
      const sets = Number(target.sets) || 0;
      totals[primary] += sets;
      for (const part of secondary) if (part in totals) totals[part] += sets / 2;
    }
  }
  return BODY_PARTS.map((p) => {
    const sets = Math.round(totals[p.id] * rounds);
    const level = sets < WEEKLY_SETS.low ? 'low' : sets > WEEKLY_SETS.high ? 'high' : 'ok';
    return { id: p.id, name: p.name, sets, level };
  });
}

// ---------- Helpers ----------

const doneSetsOf = (exercise) => (exercise.sets ?? []).filter((s) => s.done);
const finished = (workouts) => workouts.filter((w) => w.status === 'done');
const byDateAsc = (a, b) => a.date.localeCompare(b.date) || (a.startedAt ?? 0) - (b.startedAt ?? 0);

export function weekStart(key) {
  return addDays(key, -parseDateKey(key).getDay());
}

export function workoutSetCount(workout) {
  return (workout.exercises ?? []).reduce((sum, ex) => sum + doneSetsOf(ex).length, 0);
}

// ---------- Gym-days grid ----------

// { 'YYYY-MM-DD': { sets, names: ['Push'] } } for every day with a finished workout.
export function dailyActivity(workouts) {
  const days = {};
  for (const w of finished(workouts)) {
    const day = (days[w.date] ??= { sets: 0, names: [] });
    day.sets += workoutSetCount(w);
    if (w.dayName && !day.names.includes(w.dayName)) day.names.push(w.dayName);
  }
  return days;
}

// Columns of 7 days (Sunday first) ending with the week containing today.
export function heatmapWeeks(todayKey = dateKey(), weeks = 53) {
  const first = addDays(weekStart(todayKey), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
}

// ---------- Streaks (weeks that hit the weekly goal) ----------

// current: weeks in a row up to now that hit the goal. This week counts once it hits
// the goal and doesn't break the streak while it's still in progress.
// reachedOn[n]: date of the workout that first made a streak n weeks long.
export function weekStreaks(workouts, goal, todayKey = dateKey()) {
  const perWeek = new Map(); // week start -> sorted workout dates
  for (const w of finished(workouts).sort(byDateAsc)) {
    const key = weekStart(w.date);
    if (!perWeek.has(key)) perWeek.set(key, []);
    perWeek.get(key).push(w.date);
  }
  const thisWeek = weekStart(todayKey);
  const met = (key) => (perWeek.get(key)?.length ?? 0) >= goal;
  const reachedOn = {};
  let best = 0;
  let run = 0;
  if (perWeek.size) {
    const firstWeek = [...perWeek.keys()].sort()[0];
    for (let key = firstWeek; key <= thisWeek; key = addDays(key, 7)) {
      if (met(key)) {
        run += 1;
        best = Math.max(best, run);
        reachedOn[run] ??= perWeek.get(key)[goal - 1];
      } else if (key !== thisWeek) {
        run = 0;
      }
    }
  }
  let current = 0;
  let key = met(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  while (met(key)) {
    current += 1;
    key = addDays(key, -7);
  }
  return { current, best, reachedOn };
}

// ---------- Radar (sets per body part, last 30 days) ----------

export const RADAR_DAYS = 30;
export const RADAR_FULL = 40; // sets in 30 days that fill an axis (about 10 a week)
export const SECONDARY_SHARE = 0.5;

function addParts(scores, exercise, catalog, sign = 1) {
  const n = doneSetsOf(exercise).length;
  if (!n) return;
  const { primary, secondary } = partsFor(exercise, catalog);
  if (!primary) return;
  scores[primary] += sign * n;
  for (const part of secondary) if (part !== primary && part in scores) scores[part] += sign * n * SECONDARY_SHARE;
}

const emptyScores = () => Object.fromEntries(PART_IDS.map((id) => [id, 0]));
const roundScores = (scores) => Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, Math.round(v * 10) / 10]));

export function radarScores(workouts, catalog, todayKey = dateKey(), days = RADAR_DAYS) {
  const from = addDays(todayKey, -(days - 1));
  const scores = emptyScores();
  for (const w of finished(workouts)) {
    if (w.date < from || w.date > todayKey) continue;
    for (const ex of w.exercises ?? []) addParts(scores, ex, catalog);
  }
  return roundScores(scores);
}

export const radarPercent = (sets) => Math.min(100, Math.round((sets / RADAR_FULL) * 100));

// Date a 30-day window first had every axis at `percent` or more, or null.
function firstBalancedDate(workouts, catalog, percent = 50) {
  const list = finished(workouts).sort(byDateAsc);
  const scores = emptyScores();
  let tail = 0;
  for (let head = 0; head < list.length; head += 1) {
    const day = list[head].date;
    for (const ex of list[head].exercises ?? []) addParts(scores, ex, catalog);
    const from = addDays(day, -(RADAR_DAYS - 1));
    while (list[tail].date < from) {
      for (const ex of list[tail].exercises ?? []) addParts(scores, ex, catalog, -1);
      tail += 1;
    }
    if (PART_IDS.every((id) => radarPercent(scores[id] + 1e-9) >= percent)) return day;
  }
  return null;
}

// ---------- Strength ----------

// Estimated one-rep max (Epley). 1 rep is the weight itself.
export function e1rm(kg, reps) {
  if (!(kg > 0) || !(reps > 0)) return 0;
  const value = reps === 1 ? kg : kg * (1 + reps / 30);
  return Math.round(value * 10) / 10;
}

function bestSetOf(exercise) {
  let best = null;
  for (const s of doneSetsOf(exercise)) {
    const value = e1rm(s.kg, s.reps);
    if (value > 0 && (!best || value > best.e1rm)) best = { kg: s.kg, reps: s.reps, e1rm: value };
  }
  return best;
}

// One point per finished workout with this exercise, oldest first; pr marks a new best.
export function strengthSeries(workouts, exId) {
  const points = [];
  let max = 0;
  for (const w of finished(workouts).sort(byDateAsc)) {
    let best = null;
    for (const ex of w.exercises ?? []) {
      if (ex.exId !== exId) continue;
      const b = bestSetOf(ex);
      if (b && (!best || b.e1rm > best.e1rm)) best = b;
    }
    if (!best) continue;
    const pr = best.e1rm > max;
    if (pr) max = best.e1rm;
    points.push({ date: w.date, ...best, pr });
  }
  return points;
}

// A personal record is the heaviest weight lifted; at that same weight, more
// reps beat it. Less weight for more reps never does.
export const beatsRecord = (set, record) => !record || compareSet(set, record) === 'better';

// The record set among an exercise's done sets, or null.
function topSetOf(exercise) {
  let top = null;
  for (const s of doneSetsOf(exercise)) {
    if (!(s.kg >= 0) || !(s.reps > 0)) continue;
    if (beatsRecord(s, top)) top = { kg: s.kg, reps: s.reps, e1rm: e1rm(s.kg, s.reps) };
  }
  return top;
}

// Record set per exercise, newest record first. events: dates a lift beat an earlier record.
export function personalRecords(workouts, catalog = {}) {
  const best = new Map();
  const events = [];
  for (const w of finished(workouts).sort(byDateAsc)) {
    for (const ex of w.exercises ?? []) {
      const b = topSetOf(ex);
      if (!b) continue;
      const prev = best.get(ex.exId);
      if (prev && !beatsRecord(b, prev)) continue;
      if (prev) events.push(w.date);
      best.set(ex.exId, { exId: ex.exId, exName: catalog[ex.exId]?.name ?? ex.name, ...b, date: w.date, improved: Boolean(prev) });
    }
  }
  const records = [...best.values()].sort((a, b) => b.date.localeCompare(a.date) || b.kg - a.kg);
  return { records, events };
}

// The exercise logged in the most finished workouts.
export function mostTrainedExercise(workouts) {
  const counts = new Map();
  for (const w of finished(workouts)) {
    for (const exId of new Set((w.exercises ?? []).filter((ex) => doneSetsOf(ex).length).map((ex) => ex.exId))) {
      counts.set(exId, (counts.get(exId) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// ---------- Power level and rank ----------

export const POWER = { perSet30: 10, perStreakWeek: 25, perWorkout: 2 };
export const RANKS = [
  { name: 'Rookie', min: 0 },
  { name: 'Regular', min: 300 },
  { name: 'Iron', min: 700 },
  { name: 'Steel', min: 1200 },
  { name: 'Elite', min: 2000 },
  { name: 'Champion', min: 3200 },
  { name: 'Legend', min: 5000 },
];

export function powerLevel({ sets30, streak, totalWorkouts }) {
  return Math.round(POWER.perSet30 * sets30 + POWER.perStreakWeek * streak + POWER.perWorkout * totalWorkouts);
}

// { name, min, next: { name, min } | null, progress: 0..1 to the next rank }
export function rankFor(power) {
  let i = RANKS.length - 1;
  while (i > 0 && power < RANKS[i].min) i -= 1;
  const next = RANKS[i + 1] ?? null;
  const progress = next ? (power - RANKS[i].min) / (next.min - RANKS[i].min) : 1;
  return { ...RANKS[i], index: i, next, progress: Math.max(0, Math.min(1, progress)) };
}

// ---------- Achievements ----------

const LIFTS = {
  bench: (name) => /bench/.test(name),
  squat: (name) => /squat/.test(name) && !/split|bulgarian|goblet|jump|sissy/.test(name),
  deadlift: (name) => /deadlift/.test(name) && !/romanian|rdl|stiff/.test(name),
};
const LIFT_NAMES = { bench: 'Bench', squat: 'Squat', deadlift: 'Deadlift' };

export const ACHIEVEMENTS = [
  { id: 'w1', kind: 'workouts', goal: 1, name: 'First workout', desc: 'Finish your first workout' },
  ...[10, 50, 100, 250].map((n) => ({ id: `w${n}`, kind: 'workouts', goal: n, name: `${n} workouts`, desc: `Finish ${n} workouts` })),
  ...[4, 12, 26, 52].map((n) => ({ id: `s${n}`, kind: 'streak', goal: n, name: `${n}-week streak`, desc: `Hit your weekly goal ${n} weeks in a row` })),
  { id: 'pr1', kind: 'prs', goal: 1, name: 'First PR', desc: 'Beat your best on any exercise' },
  { id: 'pr10', kind: 'prs', goal: 10, name: '10 PRs', desc: 'Beat your best 10 times' },
  ...['bench', 'squat', 'deadlift'].flatMap((lift) =>
    [60, 100, 140].map((kg) => ({
      id: `${lift}${kg}`,
      kind: 'lift',
      lift,
      goal: kg,
      name: `${LIFT_NAMES[lift]} ${kg}`,
      desc: `${LIFT_NAMES[lift]} ${kg} kg for at least one rep`,
    })),
  ),
  { id: 'balanced', kind: 'balanced', goal: 50, name: 'Balanced', desc: 'Every body part at 50% or more at once' },
  { id: 'early', kind: 'early', goal: 10, name: 'Early bird', desc: '10 workouts started before 08:00' },
];

// Heaviest weight lifted for 1+ reps on a lift, and the date each threshold was first reached.
function liftHistory(workouts, catalog, lift) {
  let best = 0;
  const reached = {};
  for (const w of finished(workouts).sort(byDateAsc)) {
    for (const ex of w.exercises ?? []) {
      const name = (catalog[ex.exId]?.name ?? ex.name ?? '').toLowerCase();
      if (!LIFTS[lift](name)) continue;
      for (const s of doneSetsOf(ex)) {
        if (!(s.reps > 0) || !(s.kg > best)) continue;
        best = s.kg;
        for (const kg of [60, 100, 140]) if (best >= kg) reached[kg] ??= w.date;
      }
    }
  }
  return { best, reached };
}

export function achievements({ workouts, catalog, streak, prEvents, radar }) {
  const done = finished(workouts).sort(byDateAsc);
  const early = done.filter((w) => w.startedAt && new Date(w.startedAt).getHours() < 8);
  const lifts = Object.fromEntries(Object.keys(LIFTS).map((l) => [l, liftHistory(workouts, catalog, l)]));
  const weakest = Math.min(...PART_IDS.map((id) => radarPercent(radar[id] ?? 0)));
  let balancedOn;
  return ACHIEVEMENTS.map((a) => {
    let progress = 0;
    let date = null;
    if (a.kind === 'workouts') {
      progress = done.length;
      date = done[a.goal - 1]?.date ?? null;
    } else if (a.kind === 'streak') {
      progress = streak.best;
      date = streak.reachedOn[a.goal] ?? null;
    } else if (a.kind === 'prs') {
      progress = prEvents.length;
      date = prEvents[a.goal - 1] ?? null;
    } else if (a.kind === 'lift') {
      progress = lifts[a.lift].best;
      date = lifts[a.lift].reached[a.goal] ?? null;
    } else if (a.kind === 'balanced') {
      balancedOn ??= firstBalancedDate(workouts, catalog, a.goal);
      progress = balancedOn ? a.goal : weakest;
      date = balancedOn;
    } else if (a.kind === 'early') {
      progress = early.length;
      date = early[a.goal - 1]?.date ?? null;
    }
    return { ...a, earned: Boolean(date), date, progress: Math.min(progress, a.goal) };
  });
}

// ---------- Home dashboard ----------

// kg × reps over the ticked sets of a workout.
export function workoutVolume(workout) {
  let total = 0;
  for (const ex of workout.exercises ?? []) {
    for (const set of doneSetsOf(ex)) if (set.kg > 0 && set.reps > 0) total += set.kg * set.reps;
  }
  return Math.round(total);
}

// Finished workouts, ticked sets and volume (kg) in the `days` days ending on
// `endKey` (inclusive).
export function periodTotals(workouts, days, endKey = dateKey()) {
  const from = addDays(endKey, -(days - 1));
  const total = { workouts: 0, sets: 0, volume: 0 };
  for (const w of finished(workouts)) {
    if (w.date < from || w.date > endKey) continue;
    total.workouts += 1;
    total.sets += workoutSetCount(w);
    total.volume += workoutVolume(w);
  }
  return total;
}

// Percent change from `before` to `now`, rounded. null when there's nothing to compare with.
export function deltaPct(now, before) {
  if (!(before > 0)) return null;
  return Math.round(((now - before) / before) * 100);
}

// Volume of each 7-day stretch, oldest first, the last one ending today.
export function weeklyVolume(workouts, weeks = 8, todayKey = dateKey()) {
  return Array.from({ length: weeks }, (_, i) => {
    const end = addDays(todayKey, -7 * (weeks - 1 - i));
    return { end, volume: periodTotals(workouts, 7, end).volume };
  });
}

// Ticked sets per day of this week, Sunday first, and the same stretch of last
// week (Sunday to today's weekday) to compare with.
export function weekSets(workouts, todayKey = dateKey()) {
  const sunday = weekStart(todayKey);
  const perDay = Array(7).fill(0);
  let lastWeek = 0;
  const lastSunday = addDays(sunday, -7);
  const lastSameDay = addDays(todayKey, -7);
  for (const w of finished(workouts)) {
    const sets = workoutSetCount(w);
    if (w.date >= sunday && w.date <= addDays(sunday, 6)) perDay[parseDateKey(w.date).getDay()] += sets;
    else if (w.date >= lastSunday && w.date <= lastSameDay) lastWeek += sets;
  }
  return { perDay, total: perDay.reduce((a, b) => a + b, 0), lastWeek, todayIndex: parseDateKey(todayKey).getDay() };
}

// Average minutes of the last `count` finished workouts of this day, or null.
// Workouts under 5 minutes or over 4 hours (left running) don't count.
export function typicalDuration(workouts, dayId, count = 3) {
  const minutes = finished(workouts)
    .filter((w) => w.dayId === dayId && Number.isFinite(w.startedAt) && Number.isFinite(w.finishedAt))
    .sort((a, b) => b.date.localeCompare(a.date) || b.finishedAt - a.finishedAt)
    .map((w) => (w.finishedAt - w.startedAt) / 60000)
    .filter((m) => m >= 5 && m <= 240)
    .slice(0, count);
  if (!minutes.length) return null;
  return Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length);
}

// The last `days` days, oldest first: [{ key, trained, isToday }].
export function recentDays(workouts, days = 30, todayKey = dateKey()) {
  const trained = new Set(finished(workouts).map((w) => w.date));
  return Array.from({ length: days }, (_, i) => {
    const key = addDays(todayKey, -(days - 1 - i));
    return { key, trained: trained.has(key), isToday: key === todayKey };
  });
}

// ---------- Everything the Profile shows ----------

export function computeStats({ workouts, catalog = {}, weeklyGoal = 3, todayKey = dateKey() }) {
  const done = finished(workouts);
  const activity = dailyActivity(workouts);
  const yearFrom = addDays(todayKey, -364);
  const monthFrom = addDays(todayKey, -(RADAR_DAYS - 1));
  const week = { start: weekStart(todayKey), sets: 0, workouts: 0 };
  let sets30 = 0;
  let yearWorkouts = 0;
  for (const w of done) {
    if (w.date >= yearFrom && w.date <= todayKey) yearWorkouts += 1;
    if (w.date >= monthFrom && w.date <= todayKey) sets30 += workoutSetCount(w);
    if (w.date >= week.start && w.date <= todayKey) {
      week.workouts += 1;
      week.sets += workoutSetCount(w);
    }
  }
  const streak = weekStreaks(workouts, weeklyGoal, todayKey);
  const radar = radarScores(workouts, catalog, todayKey);
  const { records, events: prEvents } = personalRecords(workouts, catalog);
  const power = powerLevel({ sets30, streak: streak.current, totalWorkouts: done.length });
  return {
    todayKey,
    activity,
    totalWorkouts: done.length,
    yearWorkouts,
    sets30,
    week,
    streak,
    radar,
    records,
    prEvents,
    power,
    rank: rankFor(power),
    achievements: achievements({ workouts, catalog, streak, prEvents, radar }),
  };
}

// Exercises in the catalog with no body part.
export function untaggedExercises(catalog = {}) {
  return Object.entries(catalog)
    .filter(([, ex]) => !ex.primary)
    .map(([id, ex]) => ({ id, name: ex.name }));
}

// ---------- What friends can see ----------

export const PUBLIC_DAYS = 371;
export const PUBLIC_PRS = 20;

// Summary only: no workouts, sets or notes.
export function buildPublicProfile({ uid, username, displayName, photoURL, stats, now = Date.now() }) {
  const from = addDays(stats.todayKey, -(PUBLIC_DAYS - 1));
  const days = {};
  for (const [key, day] of Object.entries(stats.activity)) if (key >= from && key <= stats.todayKey) days[key] = day.sets;
  return {
    uid,
    username,
    displayName: displayName || username,
    photoURL: photoURL || null,
    updatedAt: now,
    days,
    radar: { ...stats.radar },
    streak: { current: stats.streak.current, best: stats.streak.best },
    totalWorkouts: stats.totalWorkouts,
    yearWorkouts: stats.yearWorkouts,
    power: stats.power,
    rank: stats.rank.name,
    week: { ...stats.week },
    prs: stats.records.slice(0, PUBLIC_PRS).map(({ exName, kg, reps, e1rm: best, date }) => ({ exName, kg, reps, e1rm: best, date })),
    achievements: stats.achievements.filter((a) => a.earned).map((a) => a.id),
  };
}

// ---------- Usernames ----------

export const USERNAME_RULE = '3–20 letters, numbers or _';

// Lowercase, trimmed username, or null if it breaks the rule.
export function validUsername(text) {
  const name = String(text ?? '').trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_]{3,20}$/.test(name) ? name : null;
}
