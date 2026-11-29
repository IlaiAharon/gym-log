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

// ---------- Report ----------
const failed = results.filter((r) => !r.ok);
const out = document.getElementById('results');
out.textContent = [
  failed.length ? `FAILED ${failed.length} of ${results.length}` : `PASSED ${results.length} of ${results.length}`,
  ...results.map((r) => `${r.ok ? 'pass' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`),
].join('\n');
document.title = failed.length ? 'Tests failed' : 'Tests passed';
