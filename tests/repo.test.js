// Logic and data tests. Open tests/test.html in a browser to run them.
import { createMemoryStore } from './memory-store.js';
import { createRepo, DEFAULT_SETTINGS } from '../js/repo.js';
import { dateKey, monthKey, parseDateKey, clampInt, newId } from '../js/logic.js';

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
  let calls = 0;
  const off = repo.subscribe(() => calls++);
  repo.setWeeklyGoal(5);
  off();
  repo.setWeeklyGoal(6);
  assertEqual(calls, 2); // once on subscribe, once for the first change
});

await test('memory store merge matches Firestore: nested merge, arrays replace, delete', () => {
  const store = createMemoryStore({ profile: { a: { x: 1, y: 2 }, list: [1, 2, 3] } });
  store.mergeProfile({ a: { y: 5, z: 6 }, list: [9] });
  assertEqual(store.snapshot().profile, { a: { x: 1, y: 5, z: 6 }, list: [9] });
  store.mergeProfile({ a: { x: store.del() } });
  assertEqual(store.snapshot().profile.a, { y: 5, z: 6 });
});

// ---------- Report ----------
const failed = results.filter((r) => !r.ok);
const out = document.getElementById('results');
out.textContent = [
  failed.length ? `FAILED ${failed.length} of ${results.length}` : `PASSED ${results.length} of ${results.length}`,
  ...results.map((r) => `${r.ok ? 'pass' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`),
].join('\n');
document.title = failed.length ? 'Tests failed' : 'Tests passed';
