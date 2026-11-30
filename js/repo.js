// Data operations used by the UI. Works with any store that implements the
// interface in store.js (Firestore in the app, memory-store.js in tests).
//
// Workouts copy the day and exercise names when they are created, so renaming
// or deleting anything in the split never changes past workouts.
import {
  clampInt,
  cleanName,
  newId,
  dateKey,
  monthKey,
  allWorkouts,
  lastPerformance,
  prefillSets,
  moveItem,
  dayColor,
  nextDayColor,
  MAX_REPS,
  MAX_KG,
} from './logic.js';
import { guessBodyParts, PART_IDS, computeStats } from './stats.js';

export const DEFAULT_SETTINGS = { weeklyGoal: 3, restSeconds: 120 };
export const DEFAULT_TARGET = { sets: 3, reps: 8, kg: 0 };

const clone = (value) => structuredClone(value);

// Local copy of Firestore's merge: nested objects merge, everything else replaces.
function mergeInto(target, patch) {
  const result = { ...(target ?? {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) result[key] = mergeInto(result[key], value);
    else result[key] = clone(value);
  }
  return result;
}

export function createRepo(store) {
  const state = {
    profile: null,
    months: {},
    loaded: { profile: false, months: false },
    pending: { profile: false, months: false },
    fromCache: true,
    error: null,
  };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn(state));
  let workoutsCache = null;

  const onError = (err) => {
    console.error('Gym Log data error', err);
    state.error = err;
    emit();
  };

  const unsubscribers = [
    store.watchProfile((profile, meta) => {
      state.profile = profile;
      state.loaded.profile = true;
      state.pending.profile = meta.pending;
      state.fromCache = meta.fromCache;
      emit();
    }, onError),
    store.watchMonths((months, meta) => {
      state.months = months;
      workoutsCache = null;
      state.loaded.months = true;
      state.pending.months = meta.pending;
      emit();
    }, onError),
  ];

  // Writes resolve only after the server confirms, which may be much later when
  // offline, so the UI never waits on them. The change is applied locally first
  // so the next read sees it straight away.
  const write = (promise) => {
    promise.catch(onError);
  };

  function saveProfile(patch) {
    state.profile = mergeInto(state.profile, patch);
    write(store.mergeProfile(patch));
    emit();
  }

  function setLocalWorkout(month, id, workout) {
    const current = state.months[month] ?? {};
    const workouts = { ...(current.workouts ?? {}) };
    if (workout) workouts[id] = clone(workout);
    else delete workouts[id];
    state.months = { ...state.months, [month]: { ...current, workouts } };
    workoutsCache = null;
  }

  // ---------- Reading ----------

  const getDays = () => state.profile?.days ?? [];
  const getCatalog = () => state.profile?.exercises ?? {};
  const getWorkouts = () => {
    workoutsCache ??= allWorkouts(state.months);
    return workoutsCache;
  };
  const daysCopy = () => clone(getDays());

  // Profile statistics, recomputed only when workouts, the catalog, the goal or the day change.
  let statsCache = null;
  function getStats(todayKey = dateKey()) {
    const workouts = getWorkouts();
    const catalog = getCatalog();
    const weeklyGoal = { ...DEFAULT_SETTINGS, ...(state.profile?.settings ?? {}) }.weeklyGoal;
    const c = statsCache;
    if (c && c.workouts === workouts && c.catalog === catalog && c.weeklyGoal === weeklyGoal && c.todayKey === todayKey) return c.stats;
    const stats = computeStats({ workouts, catalog, weeklyGoal, todayKey });
    statsCache = { workouts, catalog, weeklyGoal, todayKey, stats };
    return stats;
  }

  function findExerciseIdByName(name) {
    const wanted = cleanName(name).toLowerCase();
    return Object.entries(getCatalog()).find(([, ex]) => ex.name.toLowerCase() === wanted)?.[0] ?? null;
  }

  // Returns the id of the exercise with this name, adding it to the catalog if new.
  function ensureExercise(name) {
    const clean = cleanName(name);
    if (!clean) return null;
    const existing = findExerciseIdByName(clean);
    if (existing) return existing;
    const id = newId();
    saveProfile({ exercises: { [id]: { name: clean, ...guessBodyParts(clean) } } });
    return id;
  }

  function targetFor(exId) {
    for (const day of getDays()) {
      const t = day.exercises.find((e) => e.exId === exId);
      if (t) return t;
    }
    return null;
  }

  return {
    state,

    subscribe(fn) {
      listeners.add(fn);
      fn(state);
      return () => listeners.delete(fn);
    },

    isLoaded() {
      return state.loaded.profile && state.loaded.months;
    },

    hasPendingWrites() {
      return state.pending.profile || state.pending.months;
    },

    getSettings() {
      return { ...DEFAULT_SETTINGS, ...(state.profile?.settings ?? {}) };
    },

    setWeeklyGoal(value) {
      const weeklyGoal = clampInt(value, 1, 7);
      saveProfile({ settings: { weeklyGoal } });
      return weeklyGoal;
    },

    getStats,

    // ---------- Exercise catalog ----------

    getCatalog,
    findExerciseIdByName,
    ensureExercise,
    targetFor,

    exerciseName(exId) {
      return getCatalog()[exId]?.name ?? 'Exercise';
    },

    // Renames everywhere in the split. Past workouts keep the name they were logged with.
    // Returns false if the name is empty or already used by another exercise.
    renameExercise(exId, name) {
      const clean = cleanName(name);
      const other = findExerciseIdByName(clean);
      if (!clean || (other && other !== exId)) return false;
      saveProfile({ exercises: { [exId]: { name: clean } } });
      return true;
    },

    // Body parts for the profile radar. primary: one id or null; secondary: other ids.
    setExerciseParts(exId, primary, secondary = []) {
      if (!getCatalog()[exId]) return;
      const main = PART_IDS.includes(primary) ? primary : null;
      const extra = main ? [...new Set(secondary)].filter((p) => PART_IDS.includes(p) && p !== main) : [];
      saveProfile({ exercises: { [exId]: { primary: main, secondary: extra } } });
    },

    // Guesses body parts once for exercises added before tagging existed.
    tagUntaggedExercises() {
      const patch = {};
      for (const [id, ex] of Object.entries(getCatalog())) {
        if (ex.primary === undefined) patch[id] = guessBodyParts(ex.name);
      }
      if (Object.keys(patch).length) saveProfile({ exercises: patch });
      return Object.keys(patch).length;
    },

    // ---------- Split ----------

    getDays,

    getDay(dayId) {
      return getDays().find((d) => d.id === dayId) ?? null;
    },

    addDay(name) {
      const clean = cleanName(name);
      if (!clean) return null;
      const days = daysCopy();
      const day = { id: newId(), name: clean, color: nextDayColor(days), exercises: [] };
      saveProfile({ days: [...days, day] });
      return day.id;
    },

    // The day's plate colour ({ id, name, bg, fg }); days made before colours existed get one by position.
    colorOf(dayId) {
      const days = getDays();
      const index = days.findIndex((d) => d.id === dayId);
      return dayColor(days[index]?.color, Math.max(0, index));
    },

    setDayColor(dayId, colorId) {
      saveProfile({ days: daysCopy().map((d) => (d.id === dayId ? { ...d, color: colorId } : d)) });
    },

    renameDay(dayId, name) {
      const clean = cleanName(name);
      if (!clean) return false;
      saveProfile({ days: daysCopy().map((d) => (d.id === dayId ? { ...d, name: clean } : d)) });
      return true;
    },

    deleteDay(dayId) {
      saveProfile({ days: daysCopy().filter((d) => d.id !== dayId) });
    },

    moveDay(dayId, delta) {
      const days = daysCopy();
      saveProfile({ days: moveItem(days, days.findIndex((d) => d.id === dayId), delta) });
    },

    // Adds an exercise by name (reusing it if it already exists) with a starting target.
    addExerciseToDay(dayId, name) {
      const exId = ensureExercise(name);
      if (!exId) return null;
      const last = lastPerformance(getWorkouts(), exId);
      const target = last
        ? { exId, sets: last.sets.length, reps: last.sets[0].reps, kg: last.sets[0].kg }
        : { exId, ...DEFAULT_TARGET };
      saveProfile({
        days: daysCopy().map((d) => (d.id === dayId ? { ...d, exercises: [...d.exercises, target] } : d)),
      });
      return exId;
    },

    removeExerciseFromDay(dayId, index) {
      saveProfile({
        days: daysCopy().map((d) =>
          d.id === dayId ? { ...d, exercises: d.exercises.filter((_, i) => i !== index) } : d,
        ),
      });
    },

    moveExerciseInDay(dayId, index, delta) {
      saveProfile({
        days: daysCopy().map((d) => (d.id === dayId ? { ...d, exercises: moveItem(d.exercises, index, delta) } : d)),
      });
    },

    setTarget(dayId, index, { sets, reps, kg }) {
      saveProfile({
        days: daysCopy().map((d) => {
          if (d.id !== dayId) return d;
          const exercises = d.exercises.map((t, i) => {
            if (i !== index) return t;
            return {
              ...t,
              sets: sets === undefined ? t.sets : clampInt(sets, 1, 20),
              reps: reps === undefined ? t.reps : clampInt(reps, 0, MAX_REPS),
              kg: kg === undefined ? t.kg : Math.min(MAX_KG, Math.max(0, kg)),
            };
          });
          return { ...d, exercises };
        }),
      });
    },

    // ---------- Workouts ----------

    getWorkouts,

    getWorkout(id) {
      return getWorkouts().find((w) => w.id === id) ?? null;
    },

    getActiveWorkout() {
      return getWorkouts().find((w) => w.status === 'active') ?? null;
    },

    lastPerformance(exId, options) {
      return lastPerformance(getWorkouts(), exId, options);
    },

    // Sets for an exercise added to a workout: from last time, then the split target.
    prefillFor(exId, { count, excludeId, date } = {}) {
      const target = targetFor(exId);
      const last = lastPerformance(getWorkouts(), exId, { excludeId, onOrBefore: date });
      return prefillSets(count ?? target?.sets ?? last?.sets.length ?? DEFAULT_TARGET.sets, target, last);
    },

    startWorkout(dayId, date = dateKey()) {
      const day = getDays().find((d) => d.id === dayId);
      if (!day) return null;
      const workouts = getWorkouts();
      const workout = {
        id: newId(),
        date,
        dayId: day.id,
        dayName: day.name,
        dayColor: this.colorOf(day.id).id,
        status: 'active',
        startedAt: Date.now(),
        exercises: day.exercises.map((t) => ({
          exId: t.exId,
          name: getCatalog()[t.exId]?.name ?? 'Exercise',
          sets: prefillSets(t.sets, t, lastPerformance(workouts, t.exId, { onOrBefore: date })),
        })),
      };
      this.saveWorkout(workout);
      return clone(workout);
    },

    saveWorkout(workout) {
      const month = monthKey(workout.date);
      setLocalWorkout(month, workout.id, workout);
      write(store.mergeMonth(month, { workouts: { [workout.id]: clone(workout) } }));
      emit();
    },

    finishWorkout(workout) {
      this.saveWorkout({ ...workout, status: 'done', finishedAt: Date.now() });
    },

    deleteWorkout(workout) {
      const month = monthKey(workout.date);
      setLocalWorkout(month, workout.id, null);
      write(store.mergeMonth(month, { workouts: { [workout.id]: store.del() } }));
      emit();
    },

    waitForSync() {
      return store.waitForSync();
    },

    stop() {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      listeners.clear();
    },
  };
}
