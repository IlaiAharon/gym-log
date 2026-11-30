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
  heatLevel,
  heatmapWeeks,
  weekStreaks,
  radarScores,
  radarPercent,
  e1rm,
  strengthSeries,
  personalRecords,
  powerLevel,
  rankFor,
  computeStats,
  buildPublicProfile,
  validUsername,
  mostTrainedExercise,
} from '../js/stats.js';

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

await test('dailyActivity and heatLevel count done sets in finished workouts', () => {
  const workouts = [
    wk('2026-11-02', [['x', 'Bench', [[50, 5], [50, 5], [50, 5, false]]]], { dayName: 'Push' }),
    wk('2026-11-02', [['y', 'Row', [[40, 8]]]], { dayName: 'Pull' }),
    wk('2026-11-03', [['x', 'Bench', [[50, 5]]]], { status: 'active' }),
  ];
  assertEqual(dailyActivity(workouts), { '2026-11-02': { sets: 3, names: ['Push', 'Pull'] } });
  assertEqual([0, 1, 9, 10, 17, 18, 25, 26].map((n) => heatLevel(n)), [0, 1, 1, 2, 2, 3, 3, 4]);
  assertEqual(heatLevel(0, true), 1);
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
  assertEqual(records.map((r) => [r.exName, r.kg, r.reps, r.date]), [['Bench press', 85, 5, '2026-11-15']]);
  assertEqual(events, ['2026-11-15']);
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

// ---------- Report ----------
const failed = results.filter((r) => !r.ok);
const out = document.getElementById('results');
out.textContent = [
  failed.length ? `FAILED ${failed.length} of ${results.length}` : `PASSED ${results.length} of ${results.length}`,
  ...results.map((r) => `${r.ok ? 'pass' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`),
].join('\n');
document.title = failed.length ? 'Tests failed' : 'Tests passed';
