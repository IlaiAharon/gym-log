// Logic and data tests. Open tests/test.html in a browser to run them.
import { createMemoryStore } from './memory-store.js';
import { createRepo, DEFAULT_SETTINGS } from '../js/repo.js';
import {
  dateKey,
  monthKey,
  parseDateKey,
  clampInt,
  newId,
  parseReps,
  parseKg,
  formatKg,
  suggestNextDay,
  lastPerformance,
  prefillSets,
  compareSet,
  countSets,
  moveItem,
  allWorkouts,
  describeChange,
  weekSummary,
  formatLongDate,
  DAY_COLORS,
  nextDayColor,
} from '../js/logic.js';
import {
  guessBodyParts,
  dailyActivity,
  heatmapWeeks,
  weekStreaks,
  radarScores,
  radarPercent,
  e1rm,
  strengthSeries,
  personalRecords,
  beatsRecord,
  powerLevel,
  rankFor,
  computeStats,
  buildPublicProfile,
  validUsername,
  mostTrainedExercise,
  splitBalance,
  workoutVolume,
  periodTotals,
  deltaPct,
  weeklyVolume,
  weekSets,
  typicalDuration,
  recentDays,
} from '../js/stats.js';
import {
  suggestTargets,
  dayTargets,
  ingredientText,
  stepParts,
  measuresUsed,
  formatQuantity,
  formatSigned,
  describeDays,
  parseTime,
  alertTimes,
  nextAlert,
  recentAlert,
  weightSeries,
  weightTrend,
  weightChange,
  goalSummary,
  foodDay,
  sumTotals,
  recentFoods,
  alertsCalendar,
  mealForTime,
} from '../js/nutrition.js';
import { RECIPES, CATEGORIES, getRecipe, findRecipes, isHighProtein, photoUrl } from '../js/recipes/index.js';
import { STARTER_PLAN } from '../js/views/alerts.js';
import { pushAlertDocs, createPush } from '../js/push.js';
import { EXERCISES, getExercise, exerciseByName, findExercises, hasPhoto, exercisePhotoUrl } from '../js/training/exercises.js';
import { PROGRAMS, getProgram, programDays } from '../js/training/programs.js';
import { nextOccurrence, alertPayload, zonedParts } from '../functions/schedule.js';

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
  }
}
function assertEqual(actual, expected, label = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label} expected ${e}, got ${a}`);
}

// ---------- Dates (local time) ----------

await test('dateKey uses local date, not UTC', () => {
  assertEqual(dateKey(new Date(2026, 0, 1, 0, 30)), '2026-01-01');
  assertEqual(dateKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

await test('parseDateKey round-trips at local midnight', () => {
  const d = parseDateKey('2026-03-29');
  assertEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()], [2026, 2, 29, 0]);
  assertEqual(dateKey(d), '2026-03-29');
});

await test('monthKey', () => {
  assertEqual(monthKey('2026-11-29'), '2026-11');
  assertEqual(monthKey(new Date(2026, 1, 3)), '2026-02');
});

await test('clampInt', () => {
  assertEqual(clampInt(9, 1, 7), 7);
  assertEqual(clampInt(0, 1, 7), 1);
  assertEqual(clampInt('3.6', 1, 7), 4);
  assertEqual(clampInt('abc', 1, 7), 1);
});

await test('newId is unique and url-safe', () => {
  const ids = new Set(Array.from({ length: 500 }, newId));
  assertEqual(ids.size, 500);
  assertEqual([...ids].every((id) => /^[a-z0-9]{14}$/.test(id)), true);
});

// ---------- Repo + store ----------

await test('new user gets default settings', () => {
  const repo = createRepo(createMemoryStore());
  assertEqual(repo.isLoaded(), true);
  assertEqual(repo.getSettings(), DEFAULT_SETTINGS);
});

await test('setWeeklyGoal clamps and merges without touching other settings', () => {
  const store = createMemoryStore({ profile: { settings: { restSeconds: 90 } } });
  const repo = createRepo(store);
  assertEqual(repo.setWeeklyGoal(12), 7);
  assertEqual(store.snapshot().profile.settings, { restSeconds: 90, weeklyGoal: 7 });
  assertEqual(repo.getSettings().weeklyGoal, 7);
});

await test('offline writes show as pending and clear when back online', async () => {
  const store = createMemoryStore();
  const repo = createRepo(store);
  store.setOnline(false);
  repo.setWeeklyGoal(4);
  assertEqual(repo.hasPendingWrites(), true, 'pending while offline');
  assertEqual(repo.getSettings().weeklyGoal, 4, 'local value visible offline');
  let synced = false;
  const wait = repo.waitForSync().then(() => {
    synced = true;
  });
  store.setOnline(true);
  await wait;
  assertEqual(synced, true, 'waitForSync resolved');
  assertEqual(repo.hasPendingWrites(), false, 'pending cleared');
});

await test('subscribers are notified of changes and can unsubscribe', () => {
  const repo = createRepo(createMemoryStore());
  const seen = [];
  const off = repo.subscribe(() => seen.push(repo.getSettings().weeklyGoal));
  repo.setWeeklyGoal(5);
  off();
  repo.setWeeklyGoal(6);
  assertEqual(seen[0], 3, 'called on subscribe');
  assertEqual(seen.includes(5), true, 'told about the change');
  assertEqual(seen.includes(6), false, 'nothing after unsubscribe');
});

await test('memory store merge matches Firestore: nested merge, arrays replace, delete', () => {
  const store = createMemoryStore({ profile: { a: { x: 1, y: 2 }, list: [1, 2, 3] } });
  store.mergeProfile({ a: { y: 5, z: 6 }, list: [9] });
  assertEqual(store.snapshot().profile, { a: { x: 1, y: 5, z: 6 }, list: [9] });
  store.mergeProfile({ a: { x: store.del() } });
  assertEqual(store.snapshot().profile.a, { y: 5, z: 6 });
});

// ---------- Numbers ----------

await test('parseReps accepts whole numbers only', () => {
  assertEqual([parseReps('8'), parseReps(' 12 '), parseReps(''), parseReps('8.5'), parseReps('-1')], [8, 12, null, null, null]);
});

await test('parseKg accepts dot and comma decimals', () => {
  assertEqual([parseKg('82.5'), parseKg('82,5'), parseKg('100'), parseKg('.5'), parseKg(''), parseKg('abc')], [82.5, 82.5, 100, 0.5, null, null]);
  assertEqual(formatKg(82.5), '82.5');
  assertEqual(formatKg(80), '80');
});

// ---------- Workout logic ----------

const W = (id, date, dayId, exercises, status = 'done', finishedAt = 1) => ({ id, date, dayId, dayName: dayId, status, startedAt: 0, finishedAt, exercises });
const S = (reps, kg, done = true) => ({ reps, kg, done });

await test('compareSet: heavier is better, then more reps', () => {
  assertEqual(compareSet({ reps: 5, kg: 85 }, { reps: 8, kg: 80 }), 'better');
  assertEqual(compareSet({ reps: 10, kg: 75 }, { reps: 8, kg: 80 }), 'worse');
  assertEqual(compareSet({ reps: 9, kg: 80 }, { reps: 8, kg: 80 }), 'better');
  assertEqual(compareSet({ reps: 7, kg: 80 }, { reps: 8, kg: 80 }), 'worse');
  assertEqual(compareSet({ reps: 8, kg: 80 }, { reps: 8, kg: 80 }), 'same');
  assertEqual(compareSet({ reps: 8, kg: 80 }, undefined), null);
});

await test('suggestNextDay picks the day after the last finished one, wrapping', () => {
  const days = [{ id: 'push' }, { id: 'pull' }, { id: 'legs' }];
  assertEqual(suggestNextDay(days, [])?.id, 'push', 'no history');
  assertEqual(suggestNextDay(days, [W('a', '2026-11-20', 'pull', [])])?.id, 'legs');
  assertEqual(suggestNextDay(days, [W('a', '2026-11-20', 'legs', [])])?.id, 'push', 'wraps');
  assertEqual(suggestNextDay(days, [W('b', '2026-11-21', 'gone', []), W('a', '2026-11-20', 'push', [])])?.id, 'pull', 'skips deleted days');
  assertEqual(suggestNextDay(days, [W('c', '2026-11-22', 'push', [], 'active'), W('a', '2026-11-20', 'push', [])])?.id, 'pull', 'ignores active');
  assertEqual(suggestNextDay([], []), null);
});

await test('allWorkouts sorts newest first across months', () => {
  const months = {
    '2026-10': { workouts: { a: W('a', '2026-10-30', 'x', []) } },
    '2026-11': { workouts: { b: W('b', '2026-11-02', 'x', [], 'done', 5), c: W('c', '2026-11-02', 'x', [], 'done', 9) } },
  };
  assertEqual(allWorkouts(months).map((w) => w.id), ['c', 'b', 'a']);
});

await test('lastPerformance returns done sets from the newest finished workout before the date', () => {
  const list = allWorkouts({
    m: {
      workouts: {
        new: W('new', '2026-11-25', 'p', [{ exId: 'bench', sets: [S(8, 82.5), S(6, 82.5, false)] }]),
        old: W('old', '2026-11-20', 'p', [{ exId: 'bench', sets: [S(8, 80), S(8, 80)] }]),
        act: W('act', '2026-11-28', 'p', [{ exId: 'bench', sets: [S(1, 200)] }], 'active'),
      },
    },
  });
  assertEqual(lastPerformance(list, 'bench'), { workoutId: 'new', date: '2026-11-25', sets: [{ reps: 8, kg: 82.5 }] });
  assertEqual(lastPerformance(list, 'bench', { excludeId: 'new' }).workoutId, 'old');
  assertEqual(lastPerformance(list, 'bench', { onOrBefore: '2026-11-22' }).workoutId, 'old');
  assertEqual(lastPerformance(list, 'squat'), null);
});

await test('prefillSets uses last time, then target, then defaults', () => {
  const last = { sets: [{ reps: 8, kg: 80 }, { reps: 6, kg: 80 }] };
  assertEqual(prefillSets(3, { reps: 10, kg: 50 }, last), [S(8, 80, false), S(6, 80, false), S(6, 80, false)]);
  assertEqual(prefillSets(2, { reps: 10, kg: 50 }, null), [S(10, 50, false), S(10, 50, false)]);
  assertEqual(prefillSets(0, null, null).length, 3);
});

await test('countSets and moveItem', () => {
  assertEqual(countSets({ exercises: [{ sets: [S(1, 1), S(1, 1, false)] }, { sets: [S(1, 1)] }] }), { done: 2, total: 3 });
  assertEqual(moveItem(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']);
  assertEqual(moveItem(['a', 'b', 'c'], 0, -1), ['a', 'b', 'c']);
});

await test('describeChange words the difference from last time', () => {
  assertEqual(describeChange({ reps: 6, kg: 62.5 }, { reps: 6, kg: 60 }).text, '+2.5 kg');
  assertEqual(describeChange({ reps: 5, kg: 60 }, { reps: 6, kg: 60 }), {
    result: 'worse',
    text: '−1 rep',
    spoken: 'Less than last time: −1 rep',
  });
  assertEqual(describeChange({ reps: 8, kg: 60 }, { reps: 6, kg: 60 }).text, '+2 reps');
  assertEqual(describeChange({ reps: 6, kg: 60 }, { reps: 6, kg: 60 }).result, 'same');
  assertEqual(describeChange({ reps: 6, kg: 60 }, undefined), null);
});

await test('weekSummary starts on Sunday and counts finished workouts', () => {
  const list = [W('a', '2026-11-30', 'p', []), W('b', '2026-12-02', 'p', []), W('c', '2026-12-04', 'p', [], 'active'), W('d', '2026-11-29', 'p', [])];
  const week = weekSummary(list, '2026-12-04'); // a Friday
  assertEqual(week.days.map((d) => d.key)[0], '2026-11-29', 'Sunday first');
  assertEqual(week.days.map((d) => (d.gym ? 1 : 0)), [1, 1, 0, 1, 0, 0, 0]);
  assertEqual(week.count, 3);
  assertEqual(week.days[5].isToday, true);
  assertEqual(week.days[6].isFuture, true);
});

await test('dates are written in English whatever the phone language', () => {
  assertEqual(formatLongDate('2026-12-04'), 'Friday 4 December');
});

await test('nextDayColor picks unused colours, then cycles', () => {
  assertEqual(nextDayColor([]), 'yellow');
  assertEqual(nextDayColor([{ color: 'yellow' }, { color: 'silver' }]), 'blue');
  const all = DAY_COLORS.map((c) => ({ color: c.id }));
  assertEqual(nextDayColor(all), DAY_COLORS[0].id);
});

// ---------- Split editor ----------

await test('days: add, rename, reorder, delete', () => {
  const store = createMemoryStore();
  const repo = createRepo(store);
  const push = repo.addDay('  Push  ');
  const pull = repo.addDay('Pull');
  const legs = repo.addDay('Legs');
  assertEqual(repo.getDays().map((d) => d.name), ['Push', 'Pull', 'Legs']);
  repo.moveDay(legs, -1);
  assertEqual(repo.getDays().map((d) => d.id), [push, legs, pull]);
  assertEqual(repo.renameDay(pull, 'Back'), true);
  assertEqual(repo.renameDay(pull, '   '), false);
  repo.deleteDay(push);
  assertEqual(store.snapshot().profile.days.map((d) => d.name), ['Legs', 'Back']);
  assertEqual(repo.addDay(''), null);
});

await test('exercises: add reuses catalog names, targets, reorder, remove', () => {
  const store = createMemoryStore();
  const repo = createRepo(store);
  const push = repo.addDay('Push');
  const legs = repo.addDay('Legs');
  const bench = repo.addExerciseToDay(push, 'Bench press');
  repo.addExerciseToDay(push, 'Dips');
  assertEqual(repo.addExerciseToDay(legs, 'bench PRESS'), bench, 'same exercise reused');
  assertEqual(Object.keys(repo.getCatalog()).length, 2);
  repo.setTarget(push, 0, { sets: 4, reps: 6, kg: 82.5 });
  assertEqual(repo.getDay(push).exercises[0], { exId: bench, sets: 4, reps: 6, kg: 82.5 });
  repo.moveExerciseInDay(push, 0, 1);
  assertEqual(repo.getDay(push).exercises.map((e) => repo.exerciseName(e.exId)), ['Dips', 'Bench press']);
  repo.removeExerciseFromDay(push, 0);
  assertEqual(repo.getDay(push).exercises.length, 1);
  assertEqual(repo.exerciseName(bench), 'Bench press', 'catalog keeps removed exercises');
});

await test('days get plate colours that workouts copy', () => {
  const repo = createRepo(createMemoryStore());
  const push = repo.addDay('Push');
  const pull = repo.addDay('Pull');
  assertEqual([repo.colorOf(push).id, repo.colorOf(pull).id], ['yellow', 'blue']);
  repo.setDayColor(push, 'teal');
  assertEqual(repo.colorOf(push).id, 'teal');
  const w = repo.startWorkout(push, '2026-11-20');
  assertEqual(w.dayColor, 'teal');
  assertEqual(repo.colorOf('missing').id, 'yellow', 'falls back safely');
});

await test('renameExercise rejects duplicates', () => {
  const repo = createRepo(createMemoryStore());
  const day = repo.addDay('Push');
  const a = repo.addExerciseToDay(day, 'Bench press');
  repo.addExerciseToDay(day, 'Dips');
  assertEqual(repo.renameExercise(a, 'dips'), false);
  assertEqual(repo.renameExercise(a, 'Flat bench'), true);
  assertEqual(repo.exerciseName(a), 'Flat bench');
});

await test('addDays: copies a program, reuses catalog names, add or replace', () => {
  const store = createMemoryStore();
  const repo = createRepo(store);
  const old = repo.addDay('Old day');
  const bench = repo.addExerciseToDay(old, 'bench press');
  const ppl = programDays(getProgram('push-pull-legs'));
  const added = repo.addDays(ppl);
  assertEqual(repo.getDays().map((d) => d.name), ['Old day', 'Push', 'Pull', 'Legs']);
  assertEqual(added.length, 3);
  const push = repo.getDay(added[0]);
  assertEqual(push.exercises[0], { exId: bench, sets: 4, reps: 6, kg: 0 }, 'existing exercise reused');
  const face = repo.findExerciseIdByName('Face pull');
  assertEqual(repo.getCatalog()[face].primary, 'shoulders', 'library body parts');
  assertEqual(new Set(repo.getDays().map((d) => d.color)).size, 4, 'each day its own colour');
  repo.addDays(programDays(getProgram('full-body')), { replace: true });
  assertEqual(store.snapshot().profile.days.map((d) => d.name), ['Full body A', 'Full body B']);
  assertEqual(repo.addDays([{ name: '  ', exercises: [] }]), [], 'nothing to add');
});

await test('exercise library and programs are consistent', () => {
  assertEqual(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length, 'unique ids');
  assertEqual(new Set(EXERCISES.map((e) => e.name.toLowerCase())).size, EXERCISES.length, 'unique names');
  for (const e of EXERCISES) {
    for (const a of e.alts) if (!getExercise(a) || a === e.id) throw new Error(`${e.id}: bad swap ${a}`);
    if (e.steps.length < 3 || !e.tip) throw new Error(`${e.id}: needs steps and a tip`);
    if (e.name.length > 40) throw new Error(`${e.id}: name longer than the catalog allows`);
  }
  for (const p of PROGRAMS) for (const d of p.days) for (const x of d.exercises) if (!getExercise(x.ex)) throw new Error(`${p.id}: unknown exercise ${x.ex}`);
  assertEqual(exerciseByName('  BENCH press ')?.id, 'bench-press');
  assertEqual(findExercises({ part: 'legs', equipment: 'machine', text: 'calf' }).map((e) => e.id), ['calf-raise', 'seated-calf-raise']);
});

await test('exercise photos: the app shows the ones tools/exercise_photos.json lists', async () => {
  const listed = Object.keys(await (await fetch('../tools/exercise_photos.json', { cache: 'no-store' })).json()).filter((k) => !k.startsWith('_'));
  for (const id of listed) if (!getExercise(id)) throw new Error(`photo for unknown exercise ${id}`);
  assertEqual(EXERCISES.filter(hasPhoto).map((e) => e.id).sort(), listed.sort());
  assertEqual(exercisePhotoUrl(getExercise('hip-thrust')), null, 'no photo, no address');
  const url = exercisePhotoUrl(getExercise('squat'), { thumb: true });
  if (!url.endsWith('/img/exercises/thumb/squat.webp')) throw new Error(url);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
});

await test('splitBalance: weekly sets per muscle, helpers count half', () => {
  const catalog = {
    b: { name: 'Bench press', primary: 'chest', secondary: ['arms', 'shoulders'] },
    s: { name: 'Squat', primary: 'legs', secondary: [] },
    x: { name: 'Mystery', primary: null, secondary: [] },
  };
  const days = [
    { exercises: [{ exId: 'b', sets: 4 }, { exId: 'x', sets: 3 }] },
    { exercises: [{ exId: 's', sets: 5 }] },
  ];
  // 2 days, 4 workouts a week: each day twice.
  const rows = Object.fromEntries(splitBalance(days, catalog, 4).map((r) => [r.id, [r.sets, r.level]]));
  assertEqual(rows.chest, [8, 'low']);
  assertEqual(rows.arms, [4, 'low']);
  assertEqual(rows.legs, [10, 'ok']);
  assertEqual(rows.back, [0, 'low']);
  assertEqual(splitBalance([{ exercises: [{ exId: 's', sets: 25 }] }], catalog, 1)[4], { id: 'legs', name: 'Legs', sets: 25, level: 'high' });
  assertEqual(splitBalance([], catalog, 3).every((r) => r.sets === 0), true, 'no days');
});

// ---------- Logging ----------

function setupSplit() {
  const store = createMemoryStore();
  const repo = createRepo(store);
  const push = repo.addDay('Push');
  const pull = repo.addDay('Pull');
  const bench = repo.addExerciseToDay(push, 'Bench press');
  repo.setTarget(push, 0, { sets: 3, reps: 8, kg: 60 });
  const row = repo.addExerciseToDay(pull, 'Row');
  return { store, repo, push, pull, bench, row };
}

await test('startWorkout pre-fills from the target, then from last time', () => {
  const { repo, push, bench } = setupSplit();
  const first = repo.startWorkout(push, '2026-11-20');
  assertEqual(first.exercises[0].sets, [S(8, 60, false), S(8, 60, false), S(8, 60, false)]);
  assertEqual(repo.getActiveWorkout().id, first.id, 'unfinished workout is stored');
  first.exercises[0].sets = [S(8, 62.5), S(7, 62.5), S(6, 62.5, false)];
  repo.finishWorkout(first);
  assertEqual(repo.getActiveWorkout(), null);
  const second = repo.startWorkout(push, '2026-11-24');
  assertEqual(second.exercises[0].sets, [S(8, 62.5, false), S(7, 62.5, false), S(7, 62.5, false)]);
  assertEqual(second.exercises[0].exId, bench);
});

await test('finishing a workout updates its day in the split, and records go by weight', () => {
  const { repo, push, bench } = setupSplit();
  const target = () => repo.getDay(push).exercises[0];
  const first = repo.startWorkout(push, '2026-11-20');
  first.exercises[0].sets = [S(6, 70), S(8, 65), S(5, 70), S(4, 70, false)];
  repo.finishWorkout(first);
  assertEqual([target().sets, target().reps, target().kg], [4, 6, 70], 'top set, all sets');
  assertEqual([repo.personalRecord(bench).kg, repo.personalRecord(bench).reps], [70, 6]);
  // Less weight for more reps isn't a record; same weight with more reps is.
  const second = repo.startWorkout(push, '2026-11-24');
  second.exercises[0].sets = [S(12, 60), S(7, 70, false)];
  repo.finishWorkout(second);
  assertEqual([repo.personalRecord(bench).kg, repo.personalRecord(bench).reps], [70, 6]);
  assertEqual([target().sets, target().reps, target().kg], [2, 12, 60]);
  const third = repo.startWorkout(push, '2026-11-27');
  third.exercises[0].sets = [S(7, 70)];
  repo.finishWorkout(third);
  assertEqual([repo.personalRecord(bench).kg, repo.personalRecord(bench).reps], [70, 7]);
  // Fixing an older workout doesn't wind the split back.
  repo.reopenWorkout(first.id);
  const open = repo.getActiveWorkout();
  open.exercises[0].sets[0].kg = 72.5;
  repo.finishWorkout(open);
  assertEqual([target().sets, target().reps, target().kg], [1, 7, 70]);
  assertEqual(repo.personalRecord(bench).kg, 72.5);
});

await test('active workout survives a restart (new repo on the same store)', () => {
  const { store, repo, push } = setupSplit();
  const w = repo.startWorkout(push, '2026-11-20');
  w.exercises[0].sets[0].done = true;
  repo.saveWorkout(w);
  repo.stop();
  const reopened = createRepo(store);
  assertEqual(reopened.getActiveWorkout().exercises[0].sets[0].done, true);
});

await test('workouts are stored in their month document', () => {
  const { store, repo, push } = setupSplit();
  const w = repo.startWorkout(push, '2026-11-20');
  assertEqual(Object.keys(store.snapshot().months), ['2026-11']);
  assertEqual(store.snapshot().months['2026-11'].workouts[w.id].dayName, 'Push');
  repo.deleteWorkout(w);
  assertEqual(store.snapshot().months['2026-11'].workouts, {});
});

await test('renaming or deleting in the split never changes past workouts', () => {
  const { store, repo, push, bench } = setupSplit();
  const w = repo.startWorkout(push, '2026-11-20');
  repo.finishWorkout(w);
  repo.renameExercise(bench, 'Flat bench');
  repo.renameDay(push, 'Chest');
  repo.removeExerciseFromDay(push, 0);
  repo.deleteDay(push);
  const saved = store.snapshot().months['2026-11'].workouts[w.id];
  assertEqual([saved.dayName, saved.exercises[0].name, saved.exercises[0].exId], ['Push', 'Bench press', bench]);
});

await test('reopening a finished workout to fix it keeps when it ended', () => {
  const { store, repo, push } = setupSplit();
  const w = repo.startWorkout(push, '2026-11-20');
  repo.finishWorkout(w);
  const finishedAt = repo.getWorkout(w.id).finishedAt;
  assertEqual(repo.reopenWorkout(w.id), true);
  const open = repo.getActiveWorkout();
  assertEqual([open.id, open.status, open.reopened.finishedAt], [w.id, 'active', finishedAt]);
  open.exercises[0].sets[0].kg = 65;
  repo.finishWorkout(open);
  const saved = store.snapshot().months['2026-11'].workouts[w.id];
  assertEqual([saved.status, saved.finishedAt, saved.reopened, saved.exercises[0].sets[0].kg], ['done', finishedAt, undefined, 65]);
  assertEqual(repo.getActiveWorkout(), null);
});

await test('reopening waits while another workout is in progress', () => {
  const { repo, push, pull } = setupSplit();
  const old = repo.startWorkout(push, '2026-11-20');
  repo.finishWorkout(old);
  repo.startWorkout(pull, '2026-11-24');
  assertEqual(repo.reopenWorkout(old.id), false);
  assertEqual(repo.getWorkout(old.id).status, 'done');
});

await test('setRestSeconds clamps and keeps the weekly goal', () => {
  const store = createMemoryStore({ profile: { settings: { weeklyGoal: 4 } } });
  const repo = createRepo(store);
  assertEqual(repo.getSettings().restSeconds, 120, 'default');
  assertEqual(repo.setRestSeconds(900), 600);
  assertEqual(repo.setRestSeconds(-5), 0);
  assertEqual(store.snapshot().profile.settings, { weeklyGoal: 4, restSeconds: 0 });
});

await test('changing exercises mid-workout leaves the split alone', () => {
  const { repo, push, row } = setupSplit();
  const before = JSON.stringify(repo.getDay(push));
  const w = repo.startWorkout(push, '2026-11-20');
  w.exercises[0] = { exId: row, name: repo.exerciseName(row), sets: repo.prefillFor(row, { count: 2, excludeId: w.id, date: w.date }) };
  w.exercises.push({ exId: row, name: 'Row', sets: repo.prefillFor(row, { excludeId: w.id }) });
  repo.saveWorkout(w);
  assertEqual(JSON.stringify(repo.getDay(push)), before);
  assertEqual(repo.getWorkout(w.id).exercises.length, 2);
  assertEqual(repo.getWorkout(w.id).exercises[0].sets.length, 2);
});

// ---------- Profile stats ----------

// A finished workout. sets: [[kg, reps, done?], ...] per exercise.
function wk(date, exercises, extra = {}) {
  return {
    id: newId(),
    date,
    dayName: extra.dayName ?? 'Day',
    status: extra.status ?? 'done',
    startedAt: extra.startedAt ?? parseDateKey(date).getTime() + 10 * 3600e3,
    exercises: exercises.map(([exId, name, sets]) => ({
      exId,
      name,
      sets: sets.map(([kg, reps, done = true]) => ({ kg, reps, done })),
    })),
  };
}

function addDaysKey(key, n) {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

await test('guessBodyParts covers common exercise names', () => {
  const expect = {
    'Bench press': 'chest', 'Incline dumbbell press': 'chest', 'Push-ups': 'chest', 'Cable fly': 'chest', 'Pec deck': 'chest',
    'Barbell row': 'back', 'Pull-up': 'back', 'Lat pulldown': 'back', 'Chin-ups': 'back', Deadlift: 'back', Shrugs: 'back',
    'Chest supported row': 'back', 'Seated cable row': 'back',
    'Overhead press': 'shoulders', OHP: 'shoulders', 'Lateral raise': 'shoulders', 'Face pull': 'shoulders',
    'Rear delt fly': 'shoulders', 'Upright row': 'shoulders', 'Arnold press': 'shoulders', 'Push press': 'shoulders',
    'Bicep curl': 'arms', 'Hammer curl': 'arms', 'Tricep pushdown': 'arms', 'Skull crushers': 'arms', Dips: 'arms',
    'Close grip bench press': 'arms', 'Overhead tricep extension': 'arms',
    'Back squat': 'legs', 'Leg press': 'legs', 'Leg curl': 'legs', 'Calf raise': 'legs', 'Hip thrust': 'legs',
    'Bulgarian split squat': 'legs', 'Romanian deadlift': 'legs', RDL: 'legs',
    Plank: 'core', 'Hanging leg raise': 'core', Crunches: 'core', 'Ab wheel rollout': 'core', 'Russian twist': 'core',
    Zumba: null,
  };
  const wrong = Object.entries(expect).filter(([name, part]) => guessBodyParts(name).primary !== part);
  assertEqual(wrong.map(([n]) => `${n}=${guessBodyParts(n).primary}`), []);
  assertEqual(guessBodyParts('Bench press').secondary, ['arms', 'shoulders']);
  assertEqual(guessBodyParts('Deadlift').secondary, ['legs']);
});

await test('new exercises are tagged; old ones get tagged once; tags can be fixed', () => {
  const store = createMemoryStore({ profile: { exercises: { a: { name: 'Squat' }, b: { name: 'Mystery' } } } });
  const repo = createRepo(store);
  const id = repo.ensureExercise('Bench press');
  assertEqual(repo.getCatalog()[id].primary, 'chest');
  assertEqual(repo.tagUntaggedExercises(), 2);
  assertEqual([repo.getCatalog().a.primary, repo.getCatalog().b.primary], ['legs', null]);
  assertEqual(repo.tagUntaggedExercises(), 0);
  repo.setExerciseParts('b', 'core', ['core', 'arms', 'nope']);
  assertEqual(store.snapshot().profile.exercises.b, { name: 'Mystery', primary: 'core', secondary: ['arms'] });
});

await test('dailyActivity counts done sets in finished workouts', () => {
  const workouts = [
    wk('2026-11-02', [['x', 'Bench', [[50, 5], [50, 5], [50, 5, false]]]], { dayName: 'Push' }),
    wk('2026-11-02', [['y', 'Row', [[40, 8]]]], { dayName: 'Pull' }),
    wk('2026-11-03', [['x', 'Bench', [[50, 5]]]], { status: 'active' }),
  ];
  assertEqual(dailyActivity(workouts), { '2026-11-02': { sets: 3, names: ['Push', 'Pull'] } });
  const weeks = heatmapWeeks('2026-11-30');
  assertEqual([weeks.length, weeks[52][0], weeks[52][1], parseDateKey(weeks[0][0]).getDay()], [53, '2026-11-29', '2026-11-30', 0]);
});

await test('weekStreaks: goal weeks in a row, current week in progress, broken week', () => {
  const dates = ['2026-11-01', '2026-11-03', '2026-11-08', '2026-11-10', '2026-11-15', '2026-11-17', '2026-11-29'];
  const workouts = dates.map((d) => wk(d, []));
  // Weeks of Nov 1, 8, 15 hit 2; Nov 22 missed; Nov 29 (this week) has 1 so far.
  assertEqual(weekStreaks(workouts, 2, '2026-11-30'), { current: 0, best: 3, reachedOn: { 1: '2026-11-03', 2: '2026-11-10', 3: '2026-11-17' } });
  const noGap = [...workouts, wk('2026-11-23', []), wk('2026-11-24', [])];
  assertEqual(weekStreaks(noGap, 2, '2026-11-30').current, 4);
  assertEqual(weekStreaks([...noGap, wk('2026-11-30', [])], 2, '2026-11-30').current, 5);
  assertEqual(weekStreaks([], 3, '2026-11-30'), { current: 0, best: 0, reachedOn: {} });
});

await test('radarScores: 30-day window, secondary counts half, percent caps at 100', () => {
  const catalog = { b: { name: 'Bench press', primary: 'chest', secondary: ['arms'] } };
  const workouts = [
    wk('2026-11-30', [['b', 'Bench press', [[60, 5], [60, 5]]], ['q', 'Squat', [[80, 5]]]]),
    wk('2026-11-01', [['b', 'Bench press', [[60, 5]]]]),
    wk('2026-10-31', [['b', 'Bench press', [[60, 5]]]]),
  ];
  assertEqual(radarScores(workouts, catalog, '2026-11-30'), { chest: 3, back: 0, shoulders: 0, arms: 1.5, legs: 1, core: 0 });
  assertEqual([radarPercent(20), radarPercent(80)], [50, 100]);
});

await test('e1rm, strengthSeries and personalRecords', () => {
  assertEqual([e1rm(100, 1), e1rm(100, 5), e1rm(0, 5), e1rm(100, 0)], [100, 116.7, 0, 0]);
  const workouts = [
    wk('2026-11-01', [['b', 'Bench', [[80, 5], [90, 1, false]]]]),
    wk('2026-11-08', [['b', 'Bench', [[80, 4]]]]),
    wk('2026-11-15', [['b', 'Bench', [[85, 5]]], ['r', 'Row', [[0, 10]]]]),
  ];
  const series = strengthSeries(workouts, 'b');
  assertEqual(series.map((p) => [p.date, p.e1rm, p.pr]), [['2026-11-01', 93.3, true], ['2026-11-08', 90.7, false], ['2026-11-15', 99.2, true]]);
  const { records, events } = personalRecords(workouts, { b: { name: 'Bench press' } });
  assertEqual(records.map((r) => [r.exName, r.kg, r.reps, r.date]), [['Bench press', 85, 5, '2026-11-15'], ['Row', 0, 10, '2026-11-15']]);
  assertEqual(events, ['2026-11-15']);
  // Records go by weight: same weight with more reps is a record, less weight with more reps isn't.
  const byWeight = [
    wk('2026-12-01', [['p', 'Pec deck', [[85, 6], [85, 5]]]]),
    wk('2026-12-04', [['p', 'Pec deck', [[80, 12]]]]),
    wk('2026-12-08', [['p', 'Pec deck', [[85, 7]]]]),
  ];
  const pec = personalRecords(byWeight);
  assertEqual(pec.records.map((r) => [r.kg, r.reps, r.date]), [[85, 7, '2026-12-08']]);
  assertEqual(pec.events, ['2026-12-08']);
  assertEqual([beatsRecord({ kg: 87.5, reps: 1 }, pec.records[0]), beatsRecord({ kg: 85, reps: 7 }, pec.records[0]), beatsRecord({ kg: 80, reps: 20 }, pec.records[0])], [true, false, false]);
  assertEqual(mostTrainedExercise(workouts), 'b');
});

await test('power level and rank thresholds', () => {
  assertEqual(powerLevel({ sets30: 50, streak: 4, totalWorkouts: 20 }), 640);
  assertEqual([rankFor(0).name, rankFor(299).name, rankFor(300).name, rankFor(5000).name], ['Rookie', 'Rookie', 'Regular', 'Legend']);
  assertEqual([rankFor(500).next.name, rankFor(500).progress, rankFor(9999).next], ['Iron', 0.5, null]);
});

await test('achievements are computed with the date they were earned', () => {
  const workouts = Array.from({ length: 10 }, (_, i) =>
    wk(addDaysKey('2026-10-01', i * 2), [['b', 'Bench press', [[i === 9 ? 100 : 60, 3]]]], {
      startedAt: parseDateKey(addDaysKey('2026-10-01', i * 2)).getTime() + 7 * 3600e3,
    }),
  );
  const stats = computeStats({ workouts, catalog: {}, weeklyGoal: 2, todayKey: '2026-10-31' });
  const get = (id) => stats.achievements.find((a) => a.id === id);
  assertEqual([get('w1').date, get('w10').date, get('w50').earned, get('w50').progress], ['2026-10-01', '2026-10-19', false, 10]);
  assertEqual([get('bench60').date, get('bench100').date, get('bench140').progress], ['2026-10-01', '2026-10-19', 100]);
  assertEqual([get('early').earned, get('pr1').date], [true, '2026-10-19']);
  assertEqual(get('balanced').earned, false);
});

await test('public profile is a summary with no workout details', () => {
  const workouts = [wk('2026-11-29', [['b', 'Bench press', [[60, 5]]]]), wk('2025-01-01', [['b', 'Bench press', [[50, 5]]]])];
  const stats = computeStats({ workouts, catalog: {}, weeklyGoal: 1, todayKey: '2026-11-30' });
  const pub = buildPublicProfile({ uid: 'u', username: 'lifter', displayName: 'Lifter', photoURL: null, stats, now: 1 });
  assertEqual(Object.keys(pub).sort(), ['achievements', 'days', 'displayName', 'photoURL', 'power', 'prs', 'radar', 'rank', 'streak', 'totalWorkouts', 'uid', 'updatedAt', 'username', 'week', 'yearWorkouts']);
  assertEqual(pub.days, { '2026-11-29': 1 });
  assertEqual(pub.week, { start: '2026-11-29', sets: 1, workouts: 1 });
  assertEqual(JSON.stringify(pub).includes('"sets":['), false);
});

await test('validUsername', () => {
  assertEqual(['Lifter_1', '@gym', ' ab ', 'a-b', 'x'.repeat(21), 'ok_name'].map(validUsername), ['lifter_1', 'gym', null, null, null, 'ok_name']);
});

// ---------- Food: targets ----------

await test('suggestTargets: Mifflin-St Jeor with activity, rounded', () => {
  const t = suggestTargets({ sex: 'male', kg: 80, cm: 180, age: 30, activity: 'moderate', aim: 'maintain' });
  assertEqual(t, { maintenance: 2760, calories: 2750, protein: 145, carbs: 375, fat: 75, floored: false });
  const cut = suggestTargets({ sex: 'male', kg: 80, cm: 180, age: 30, activity: 'moderate', aim: 'lose' });
  assertEqual([cut.calories, cut.protein], [2250, 160], 'deficit and more protein while losing');
});

await test('suggestTargets: never below the safe minimum, and null when incomplete', () => {
  const t = suggestTargets({ sex: 'female', kg: 45, cm: 150, age: 60, activity: 'low', aim: 'lose' });
  assertEqual([t.calories, t.floored], [1200, true]);
  assertEqual(suggestTargets({ sex: 'male', kg: 80, cm: null, age: 30 }), null);
});

await test('dayTargets fills empty macros from calories', () => {
  assertEqual(dayTargets({ calories: null }), null);
  assertEqual(dayTargets({ calories: 2000, protein: 150, carbs: null, fat: null }, 80), { calories: 2000, protein: 150, carbs: 225, fat: 55 });
  assertEqual(dayTargets({ calories: 2000, protein: null, carbs: null, fat: null }, 80).protein, 145, 'protein from body weight');
});

// ---------- Food: formatting and recipes ----------

await test('ingredientText scales and rounds to something measurable', () => {
  assertEqual(ingredientText([50, 'g', 'rolled oats']), { amount: '50 g', name: 'rolled oats' });
  assertEqual(ingredientText([175, 'g', 'rice']), { amount: '175 g', name: 'rice' }, 'unscaled stays exact');
  assertEqual(ingredientText([50, 'g', 'oats'], 1.5), { amount: '75 g', name: 'oats' });
  assertEqual(ingredientText([2, '', 'egg|eggs'], 0.5), { amount: '1', name: 'egg' });
  assertEqual(ingredientText([2, '', 'egg|eggs'], 1.5), { amount: '3', name: 'eggs' });
  assertEqual(ingredientText([0.5, '', 'avocado|avocados']), { amount: '½', name: 'avocado' });
  assertEqual(ingredientText([1, 'tbsp', 'olive oil'], 1.5), { amount: '1½ tbsp', name: 'olive oil' });
  assertEqual(ingredientText([null, '', 'Salt and pepper']), { amount: '', name: 'Salt and pepper' });
  assertEqual([formatQuantity(0.1), formatQuantity(2.75), formatSigned(-1.25), formatSigned(0.04), formatSigned(0.4)], ['¼', '2¾', '−1.3', '0.0', '+0.4']);
  assertEqual(ingredientText([1, 'tbsp', 'olive oil'], 1, { long: true }), { amount: '1 tablespoon', name: 'olive oil' }, 'spoons in full');
  assertEqual(ingredientText([1, 'tbsp', 'olive oil'], 1.5, { long: true }).amount, '1½ tablespoons');
  assertEqual(ingredientText([0.5, 'tsp', 'salt'], 1, { long: true }).amount, '½ teaspoon');
  assertEqual(ingredientText([50, 'g', 'oats'], 1, { long: true }).amount, '50 g', 'grams unchanged');
});

await test('stepParts puts scaled amounts inside a step', () => {
  const ings = [[50, 'g', 'rolled oats'], [2, '', 'egg|eggs'], [1, 'tsp', 'honey']];
  assertEqual(stepParts('Put {0} and {1} in a bowl.', ings), ['Put ', { amount: '50 g rolled oats' }, ' and ', { amount: '2 eggs' }, ' in a bowl.']);
  assertEqual(stepParts('Add {2}.', ings, 2), ['Add ', { amount: '2 teaspoons honey' }, '.']);
  assertEqual(stepParts('Crack in {1}.', ings, 0.5), ['Crack in ', { amount: '1 egg' }, '.']);
  assertEqual(stepParts('Make {#16} balls.', ings, 0.5), ['Make ', '8', ' balls.'], 'counts scale');
  assertEqual(stepParts('Stir {9} well.', ings), ['Stir ', '{9}', ' well.'], 'unknown ingredient left alone');
  const onion = [[1, '', 'onion|onions']];
  assertEqual(stepParts('Peel {0}. Cut {0:it} up.', onion), ['Peel ', { amount: '1 onion' }, '. Cut ', 'it', ' up.']);
  assertEqual(stepParts('Peel {0}. Cut {0:it} up.', onion, 2), ['Peel ', { amount: '2 onions' }, '. Cut ', 'them', ' up.'], 'it becomes them');
  assertEqual(measuresUsed(ings), { spoons: true, grams: true, millilitres: false });
});

await test('recipe library: unique ids, complete and consistent', () => {
  assertEqual(RECIPES.length >= 60, true, 'plenty of recipes');
  assertEqual(new Set(RECIPES.map((r) => r.id)).size, RECIPES.length, 'unique ids');
  for (const c of CATEGORIES) assertEqual(RECIPES.filter((r) => r.category === c.id).length >= 10, true, `10+ in ${c.id}`);
  for (const r of RECIPES) {
    const label = r.id;
    assertEqual(typeof r.name === 'string' && r.name.length > 3 && typeof r.intro === 'string', true, `${label} text`);
    assertEqual(r.minutes > 0 && r.servings >= 1, true, `${label} time and servings`);
    assertEqual(r.steps.length >= 3 && r.ingredients.length >= 2, true, `${label} steps and ingredients`);
    for (const ing of r.ingredients) {
      const ok = ing.length === 3 && (ing[0] === null || ing[0] > 0) && ['', 'g', 'ml', 'tbsp', 'tsp'].includes(ing[1]) && typeof ing[2] === 'string';
      assertEqual(ok, true, `${label} ingredient ${JSON.stringify(ing)}`);
    }
    // Beginner-proof: the tools are listed, and every measured ingredient is
    // used in a step with its amount ({n}), so nobody has to scroll back up.
    assertEqual(Array.isArray(r.tools) && r.tools.length >= 1 && r.tools.every((t) => typeof t === 'string' && t.length > 2), true, `${label} tools`);
    const refs = r.steps.flatMap((s) => [...s.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])));
    for (const n of refs) assertEqual(n < r.ingredients.length && r.ingredients[n][0] !== null, true, `${label} step uses {${n}}`);
    for (const s of r.steps) {
      for (const m of s.matchAll(/\{(\d+):it\}/g)) assertEqual(Number(m[1]) < r.ingredients.length, true, `${label} step uses {${m[1]}:it}`);
      assertEqual(/[{}]/.test(s.replace(/\{#?\d+(:it)?\}/g, '')), false, `${label} stray brace in "${s}"`);
    }
    r.ingredients.forEach((ing, n) => {
      if (ing[0] !== null) assertEqual(refs.includes(n), true, `${label} step amount for ${ing[2]}`);
    });
    const fromMacros = r.protein * 4 + r.carbs * 4 + r.fat * 9;
    assertEqual(Math.abs(fromMacros - r.kcal) / r.kcal <= 0.12, true, `${label} kcal ${r.kcal} vs macros ${fromMacros}`);
  }
  for (const item of STARTER_PLAN) assertEqual(Boolean(getRecipe(item.recipeId)), true, `starter plan ${item.recipeId}`);
});

await test('recipe photos: every recipe has a photo and a thumbnail', async () => {
  assertEqual(photoUrl(getRecipe('shakshuka')).endsWith('/img/recipes/shakshuka.webp'), true, 'photo path');
  assertEqual(photoUrl(getRecipe('shakshuka'), { thumb: true }).endsWith('/img/recipes/thumb/shakshuka.webp'), true, 'thumb path');
  const missing = [];
  const checks = RECIPES.flatMap((r) => [false, true].map((thumb) => ({ r, thumb })));
  // A few at a time: the simple local test server can't take 144 at once.
  for (let i = 0; i < checks.length; i += 8) {
    await Promise.all(
      checks.slice(i, i + 8).map(async ({ r, thumb }) => {
        const res = await fetch(photoUrl(r, { thumb }), { method: 'HEAD', cache: 'no-store' });
        if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) missing.push(`${thumb ? 'thumb/' : ''}${r.id}`);
      }),
    );
  }
  assertEqual(missing.sort(), [], 'missing photos');
});

await test('findRecipes: words, category and filters combine', () => {
  const salmon = findRecipes({ text: 'salmon' }).map((r) => r.id);
  assertEqual(salmon.includes('honey-garlic-salmon') && salmon.includes('smoked-salmon-bagel'), true);
  assertEqual(findRecipes({ text: 'salmon', category: 'dinner' }).every((r) => r.category === 'dinner'), true);
  const vegan = findRecipes({ filters: ['vegan'] });
  assertEqual(vegan.length > 5 && vegan.every((r) => r.tags.includes('vegan')), true);
  assertEqual(findRecipes({ filters: ['vegetarian'] }).length > vegan.length, true, 'vegetarian includes vegan');
  assertEqual(findRecipes({ filters: ['saved'], favorites: { 'shakshuka': 1 } }).map((r) => r.id), ['shakshuka']);
  assertEqual(findRecipes({ filters: ['protein'] }).every(isHighProtein), true);
  assertEqual(findRecipes({ text: 'chickpeas tahini' }).map((r) => r.id), ['homemade-hummus']);
});

// ---------- Food: log and weight ----------

await test('foodDay, sumTotals and recentFoods', () => {
  const months = {
    '2026-11': {
      food: {
        '2026-11-29': { a: { name: 'Oats', meal: 'breakfast', kcal: 400, protein: 20, carbs: 60, fat: 8, servings: 1, at: 1 } },
        '2026-11-30': {
          b: { name: 'Shake', meal: 'snack', kcal: 300, protein: 30, carbs: 20, fat: 5, servings: 2, at: 5 },
          c: { name: 'oats', meal: 'breakfast', kcal: 410, protein: 21, carbs: 61, fat: 8, servings: 1, at: 2 },
        },
      },
    },
  };
  assertEqual(foodDay(months, '2026-11-30').map((e) => e.id), ['c', 'b'], 'in the order added');
  assertEqual(sumTotals(foodDay(months, '2026-11-30')), { kcal: 1010, protein: 81, carbs: 101, fat: 18 }, 'servings multiply');
  assertEqual(foodDay(months, '2026-10-01'), []);
  assertEqual(recentFoods(months, '2026-11-30').map((f) => [f.name, f.kcal]), [['Shake', 300], ['oats', 410]], 'newest first, one per name');
});

await test('weightTrend, weightChange and goalSummary', () => {
  const months = { '2026-11': { weights: { '2026-11-02': 84, '2026-11-09': 83.5, '2026-11-16': 83, '2026-11-23': 82.5, '2026-11-30': 82 } } };
  const series = weightSeries(months);
  assertEqual(series.map((p) => p.kg), [84, 83.5, 83, 82.5, 82]);
  assertEqual(weightTrend(series, '2026-11-30'), -0.5, 'half a kilo a week');
  assertEqual(weightTrend(series.slice(-2), '2026-11-30'), null, 'too few weigh-ins');
  assertEqual(weightChange(series, '2026-11-30', 14), { kg: -1, since: '2026-11-16' });
  const goal = goalSummary({ current: 82, goal: 78, start: 84, goalDate: '2027-01-25', trend: -0.5, todayKey: '2026-11-30' });
  assertEqual([goal.toGo, goal.reached, Math.round(goal.progress * 100), goal.eta, goal.perWeekNeeded], [-4, false, 33, '2027-01-25', -0.5]);
  assertEqual(goalSummary({ current: 77.8, goal: 78, start: 84, trend: -0.5, todayKey: '2026-11-30' }).reached, true);
  assertEqual(goalSummary({ current: 82, goal: 78, start: 84, trend: 0.3, todayKey: '2026-11-30' }).eta, null, 'no date while moving away');
});

// ---------- Food: alerts ----------

await test('alert times: days, on/off, next and recent', () => {
  const reminders = [
    { id: 'a', time: '08:00', days: [0, 1, 2, 3, 4, 5, 6], on: true },
    { id: 'b', time: '13:30', days: [1], on: true }, // Mondays only
    { id: 'c', time: '12:00', days: [0, 1, 2, 3, 4, 5, 6], on: false },
  ];
  const monday = new Date(2026, 10, 30, 8, 30); // Monday 30 Nov 2026, 08:30
  assertEqual(nextAlert(reminders, monday).reminder.id, 'b');
  assertEqual(nextAlert(reminders, new Date(2026, 10, 30, 14, 0)).at.getDate(), 1, 'tomorrow 08:00');
  assertEqual(recentAlert(reminders, monday, 60).reminder.id, 'a');
  assertEqual(recentAlert(reminders, monday, 20), null);
  const day = alertTimes(reminders, new Date(2026, 10, 30, 0, 0), new Date(2026, 10, 30, 23, 59)).map((x) => x.reminder.id);
  assertEqual(day, ['a', 'b'], 'off alerts never go off');
  assertEqual(alertTimes(reminders, new Date(2026, 10, 30, 8, 0), new Date(2026, 10, 30, 9, 0)).length, 0, 'start is exclusive');
  assertEqual([parseTime('8:05'), parseTime('24:00'), parseTime('x')], [485, null, null]);
  assertEqual([describeDays([0, 1, 2, 3, 4, 5, 6]), describeDays([0, 1, 2, 3, 4]), describeDays([1, 3, 5]), describeDays([5, 6])], ['Every day', 'Sun–Thu', 'Mon, Wed, Fri', 'Fri, Sat']);
  assertEqual([mealForTime(new Date(2026, 0, 1, 7)), mealForTime(new Date(2026, 0, 1, 13)), mealForTime(new Date(2026, 0, 1, 19)), mealForTime(new Date(2026, 0, 1, 16, 30))], ['breakfast', 'lunch', 'dinner', 'snack']);
});

await test('alertsCalendar writes repeating events with an alarm', () => {
  const reminders = [
    { id: 'a', time: '08:00', days: [0, 1, 2, 3, 4, 5, 6], on: true },
    { id: 'b', time: '13:30', days: [3, 1], on: true },
    { id: 'c', time: '12:00', days: [1], on: false },
  ];
  const describe = (r) => ({ title: `Time to eat; ${r.id}`, body: 'A long description, '.repeat(6) });
  const ics = alertsCalendar(reminders, describe, new Date(2026, 10, 30, 9, 0));
  assertEqual(ics.includes('\r\n') && ics.endsWith('END:VCALENDAR\r\n'), true, 'CRLF line endings');
  assertEqual((ics.match(/BEGIN:VEVENT/g) ?? []).length, 2, 'off alerts left out');
  assertEqual(ics.includes('RRULE:FREQ=DAILY') && ics.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,WE'), true);
  assertEqual(ics.includes('DTSTART:20261130T080000') && ics.includes('DTSTART:20261130T133000'), true, 'starts on a repeat day');
  assertEqual(ics.includes('SUMMARY:Time to eat\\; a'), true, 'text escaped');
  assertEqual(ics.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75), true, 'long lines folded');
  assertEqual(ics.includes('TRIGGER:PT0M'), true);
});

// ---------- Food: repo ----------

await test('repo: food log add, update, delete', () => {
  const store = createMemoryStore();
  const repo = createRepo(store);
  const id = repo.addFood('2026-11-30', { name: '  Protein   oats ', meal: 'breakfast', kcal: 510, protein: 46, carbs: 56, fat: 11, recipeId: 'protein-overnight-oats' });
  assertEqual(repo.getFoodDay('2026-11-30').map((e) => [e.id, e.name, e.servings]), [[id, 'Protein oats', 1]]);
  assertEqual(store.snapshot().months['2026-11'].food['2026-11-30'][id].kcal, 510, 'saved to the month');
  repo.updateFood('2026-11-30', id, { servings: 1.5, meal: 'snack' });
  const [entry] = repo.getFoodDay('2026-11-30');
  assertEqual([entry.servings, entry.meal, entry.recipeId], [1.5, 'snack', 'protein-overnight-oats']);
  assertEqual(repo.recentFoods(30, '2026-11-30').map((f) => f.name), ['Protein oats']);
  repo.deleteFood('2026-11-30', id);
  assertEqual(repo.getFoodDay('2026-11-30'), []);
  assertEqual(store.snapshot().months['2026-11'].food['2026-11-30'], {}, 'removed from the store');
  repo.restoreFood('2026-11-30', entry);
  const [back] = repo.getFoodDay('2026-11-30');
  assertEqual([back.id, back.name, back.servings, back.meal, back.at], [id, 'Protein oats', 1.5, 'snack', entry.at], 'undo puts it back as it was');
  repo.deleteFood('2026-11-30', id);
  assertEqual(repo.addFood('not-a-date', { name: 'x', kcal: 1 }), null);
});

await test('repo: weights, goal and targets', () => {
  const store = createMemoryStore();
  const repo = createRepo(store);
  assertEqual(repo.setWeight('2026-11-01', 5), null, 'out of range');
  repo.setWeight('2026-11-01', 84.04);
  repo.setWeight('2026-12-01', 82);
  assertEqual(repo.getWeights(), [{ date: '2026-11-01', kg: 84 }, { date: '2026-12-01', kg: 82 }]);
  assertEqual(repo.setWeightGoal(78, '2027-03-01'), true);
  assertEqual([repo.getNutrition().goalWeight, repo.getNutrition().startWeight, repo.getNutrition().goalDate], [78, 82, '2027-03-01']);
  repo.deleteWeight('2026-12-01');
  assertEqual(repo.latestWeight(), { date: '2026-11-01', kg: 84 });
  assertEqual(repo.getTargets(), null, 'no calorie goal yet');
  repo.setNutrition({ calories: 2400, protein: 180, carbs: '', fat: null });
  assertEqual(repo.getTargets(), { calories: 2400, protein: 180, carbs: 275, fat: 65 });
  assertEqual(store.snapshot().profile.nutrition.calories, 2400);
  repo.clearWeightGoal();
  assertEqual(repo.getNutrition().goalWeight, null);
});

await test('repo: meal alerts and saved recipes', () => {
  const store = createMemoryStore();
  const repo = createRepo(store);
  const late = repo.saveReminder({ time: '20:00', what: 'Dinner', meal: 'dinner', days: [1, 1, 9, 3] });
  const early = repo.saveReminder({ time: '7:30', what: '', recipeId: 'protein-overnight-oats', meal: 'nope' });
  assertEqual(repo.saveReminder({ time: '25:00' }), null, 'bad time refused');
  const list = repo.getReminders();
  assertEqual(list.map((r) => [r.id, r.time, r.meal, r.days.length, r.on]), [[early, '07:30', 'snack', 7, true], [late, '20:00', 'dinner', 2, true]]);
  repo.setReminderOn(late, false);
  assertEqual(repo.getReminders()[1].on, false);
  repo.saveReminder({ ...repo.getReminders()[1], time: '19:45' });
  assertEqual(repo.getReminders()[1].time, '19:45', 'edited in place');
  repo.deleteReminder(early);
  assertEqual(repo.getReminders().map((r) => r.id), [late]);
  assertEqual(Object.keys(store.snapshot().profile.reminders), [late], 'deleted from the store');
  assertEqual(repo.toggleFavorite('shakshuka'), true);
  assertEqual(repo.isFavorite('shakshuka'), true);
  assertEqual(repo.toggleFavorite('shakshuka'), false);
  assertEqual(store.snapshot().profile.favoriteRecipes, {});
});

// ---------- Push: server schedule (functions/schedule.js) ----------

await test('server: next alert time in the owner’s time zone, across daylight saving', () => {
  const daily = { time: '08:00', days: [0, 1, 2, 3, 4, 5, 6], timeZone: 'Asia/Jerusalem' };
  const at = (iso) => nextOccurrence(daily, new Date(iso))?.toISOString();
  assertEqual(at('2026-11-30T05:00:00Z'), '2026-11-30T06:00:00.000Z', 'winter, UTC+2');
  assertEqual(at('2026-11-30T06:00:00Z'), '2026-12-01T06:00:00.000Z', 'strictly after: tomorrow');
  assertEqual(at('2026-07-01T04:00:00Z'), '2026-07-01T05:00:00.000Z', 'summer, UTC+3');
  assertEqual(at('2026-10-24T06:00:00Z'), '2026-10-25T06:00:00.000Z', 'the morning clocks go back');
  const mondays = { time: '07:30', days: [1], timeZone: 'America/New_York' };
  assertEqual(nextOccurrence(mondays, new Date('2026-11-30T15:00:00Z')).toISOString(), '2026-12-07T12:30:00.000Z', 'next Monday');
  assertEqual(nextOccurrence({ ...daily, timeZone: 'Nowhere/City' }, new Date('2026-11-30T09:00:00Z')).toISOString(), '2026-12-01T08:00:00.000Z', 'bad zone: UTC');
  assertEqual([nextOccurrence({ ...daily, days: [] }), nextOccurrence({ ...daily, time: '8am' })], [null, null], 'one-off or broken: never again');
  assertEqual(zonedParts(new Date('2026-11-30T22:30:00Z'), 'Asia/Jerusalem').day, 1, 'local date can differ from UTC');
});

await test('server: push message is cleaned before sending', () => {
  assertEqual(alertPayload('abc', { title: 'Time to eat: Shakshuka', body: 'Breakfast', hash: '#/recipe/shakshuka' }), {
    title: 'Time to eat: Shakshuka',
    body: 'Breakfast',
    hash: '#/recipe/shakshuka',
    tag: 'meal-abc',
  });
  const odd = alertPayload('x', { title: 'x'.repeat(500), body: 42, hash: 'javascript:alert(1)' });
  assertEqual([odd.title.length, odd.body, odd.hash], [120, '', '#/food']);
  assertEqual(alertPayload('y', {}).title, 'Time to eat');
});

// ---------- Push: the app's copy of alerts for the server (js/push.js) ----------

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

// Like push-store.js, with snapshots arriving after the write, as Firestore's do.
function fakePushStore(initial = {}) {
  const data = { devices: {}, alerts: {}, ...structuredClone(initial) };
  const watchers = { devices: new Set(), alerts: new Set() };
  const notify = (kind) => setTimeout(() => watchers[kind].forEach((fn) => fn(structuredClone(data[kind]))));
  const writes = [];
  const watcher = (kind) => (fn) => {
    watchers[kind].add(fn);
    notify(kind);
    return () => watchers[kind].delete(fn);
  };
  return {
    data,
    writes,
    notify,
    watchDevices: watcher('devices'),
    watchAlerts: watcher('alerts'),
    async saveDevice(id, value) { data.devices[id] = value; writes.push(`device ${id}`); notify('devices'); },
    async deleteDevice(id) { delete data.devices[id]; writes.push(`-device ${id}`); notify('devices'); },
    async saveAlert(id, value) { data.alerts[id] = value; writes.push(`alert ${id}`); notify('alerts'); },
    async deleteAlert(id) { delete data.alerts[id]; writes.push(`-alert ${id}`); notify('alerts'); },
  };
}

await test('pushAlertDocs: only alerts that are on, with their next time and text', () => {
  const reminders = [
    { id: 'a', time: '08:00', days: [3, 1], on: true, what: '', recipeId: 'shakshuka', meal: 'breakfast' },
    { id: 'b', time: '12:00', days: [0, 1, 2, 3, 4, 5, 6], on: false, what: 'Lunch', meal: 'lunch' },
  ];
  const docs = pushAlertDocs(reminders, { timeZone: 'Asia/Jerusalem', now: new Date(2026, 10, 30, 9, 0) });
  assertEqual(Object.keys(docs), ['a']);
  assertEqual([docs.a.days, docs.a.timeZone, docs.a.title, docs.a.hash], [[1, 3], 'Asia/Jerusalem', 'Time to eat: Shakshuka', '#/recipe/shakshuka']);
  assertEqual(docs.a.nextAt.getTime(), new Date(2026, 11, 2, 8, 0).getTime(), 'next Wednesday 08:00');
});

await test('push sync: copies alerts for the server only while a phone is signed up', async () => {
  const store = createMemoryStore({
    profile: {
      reminders: {
        a: { time: '08:00', days: [0, 1, 2, 3, 4, 5, 6], on: true, what: 'Oats', recipeId: null, meal: 'breakfast' },
        b: { time: '20:00', days: [0, 1, 2, 3, 4, 5, 6], on: false, what: 'Dinner', recipeId: null, meal: 'dinner' },
      },
    },
  });
  const repo = createRepo(store);
  const old = { time: '09:00', days: [1], timeZone: 'UTC', title: 'Old', body: '', hash: '#/food', nextAt: new Date() };
  const oneOff = { ...old, days: [], title: 'Test alert' };
  const pushStore = fakePushStore({ alerts: { gone: old, 'test-1': oneOff } });
  const push = createPush({ store: pushStore, repo, getSubscription: async () => null, timeZone: () => 'Asia/Jerusalem' });
  await tick();
  await tick();
  assertEqual(Object.keys(pushStore.data.alerts), ['test-1'], 'no phone: copies removed, one-off test left for the server');
  assertEqual(push.status(), 'unconfigured', 'no public key in firebase-config.js yet');

  pushStore.data.devices.d1 = { endpoint: 'https://push.example/1', keys: {} };
  pushStore.notify('devices');
  await tick();
  await tick();
  assertEqual(Object.keys(pushStore.data.alerts).sort(), ['a', 'test-1'], 'a phone signed up: alerts that are on are copied');
  assertEqual([pushStore.data.alerts.a.title, pushStore.data.alerts.a.timeZone], ['Time to eat: Oats', 'Asia/Jerusalem']);

  const before = pushStore.writes.length;
  pushStore.data.alerts.a = { ...pushStore.data.alerts.a, nextAt: new Date(Date.now() + 86400e3) }; // the server moved it on
  pushStore.notify('alerts');
  await tick();
  push.sync();
  await tick();
  assertEqual(pushStore.writes.length, before, 'nothing rewritten when only nextAt changed');

  repo.saveReminder({ ...repo.getReminders().find((r) => r.id === 'a'), time: '07:15' });
  push.sync();
  await tick();
  assertEqual(pushStore.data.alerts.a.time, '07:15', 'edited alert copied again');

  repo.setReminderOn('a', false);
  push.sync();
  await tick();
  assertEqual(Object.keys(pushStore.data.alerts), ['test-1'], 'turned off: copy removed');
  push.stop();
});

// ---------- Home dashboard ----------

{
  const set = (kg, reps, done = true) => ({ kg, reps, done });
  const wk = (date, sets, extra = {}) => ({ id: date + (extra.dayId ?? ''), date, status: 'done', dayId: 'd1', exercises: [{ exId: 'e', sets }], ...extra });
  const list = [
    wk('2026-12-02', [set(100, 5), set(100, 5), set(50, 10, false)], { startedAt: 0, finishedAt: 50 * 60000 }), // Wed, today
    wk('2026-11-30', [set(60, 10)], { startedAt: 0, finishedAt: 40 * 60000 }), // Mon
    wk('2026-11-24', [set(80, 5), set(80, 5)], { startedAt: 0, finishedAt: 60 * 60000 }), // last Tue
    wk('2026-11-01', [set(10, 10)], { startedAt: 0, finishedAt: 3 * 60000 }), // too short to count for duration
    { id: 'x', date: '2026-12-01', status: 'active', dayId: 'd1', exercises: [{ exId: 'e', sets: [set(500, 5)] }] },
  ];

  await test('workoutVolume counts ticked sets only', () => {
    assertEqual(workoutVolume(list[0]), 1000);
  });

  await test('periodTotals sums finished workouts in the window', () => {
    assertEqual(periodTotals(list, 7, '2026-12-02'), { workouts: 2, sets: 3, volume: 1600 });
    assertEqual(periodTotals(list, 30, '2026-12-02'), { workouts: 3, sets: 5, volume: 2400 });
    assertEqual(periodTotals(list, 30, '2026-11-02'), { workouts: 1, sets: 1, volume: 100 });
  });

  await test('deltaPct', () => {
    assertEqual(deltaPct(120, 100), 20);
    assertEqual(deltaPct(90, 120), -25);
    assertEqual(deltaPct(5, 0), null);
  });

  await test('weeklyVolume: rolling 7-day stretches ending today', () => {
    const weeks = weeklyVolume(list, 3, '2026-12-02');
    assertEqual(weeks.map((w) => w.end), ['2026-11-18', '2026-11-25', '2026-12-02']);
    assertEqual(weeks.map((w) => w.volume), [0, 800, 1600]);
  });

  await test('weekSets: per day this week and the same stretch of last week', () => {
    const week = weekSets(list, '2026-12-02');
    assertEqual(week.perDay, [0, 1, 0, 2, 0, 0, 0]);
    assertEqual([week.total, week.lastWeek, week.todayIndex], [3, 2, 3]);
  });

  await test('typicalDuration averages recent finished workouts of the day', () => {
    assertEqual(typicalDuration(list, 'd1'), 50);
    assertEqual(typicalDuration(list, 'd1', 1), 50);
    assertEqual(typicalDuration(list, 'other'), null);
  });

  await test('recentDays marks trained days and today', () => {
    const days = recentDays(list, 3, '2026-12-02');
    assertEqual(days, [
      { key: '2026-11-30', trained: true, isToday: false },
      { key: '2026-12-01', trained: false, isToday: false },
      { key: '2026-12-02', trained: true, isToday: true },
    ]);
  });
}

// ---------- Report ----------
const failed = results.filter((r) => !r.ok);
const out = document.getElementById('results');
out.textContent = [
  failed.length ? `FAILED ${failed.length} of ${results.length}` : `PASSED ${results.length} of ${results.length}`,
  ...results.map((r) => `${r.ok ? 'pass' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`),
].join('\n');
document.title = failed.length ? 'Tests failed' : 'Tests passed';
