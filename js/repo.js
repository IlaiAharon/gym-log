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
  targetFromSets,
  moveItem,
  dayColor,
  nextDayColor,
  MAX_REPS,
  MAX_KG,
} from './logic.js';
import { guessBodyParts, PART_IDS, computeStats, personalRecords } from './stats.js';
import { MEALS, ALL_DAYS, parseTime, foodDay, recentFoods, weightSeries, dayTargets } from './nutrition.js';

export const DEFAULT_SETTINGS = { weeklyGoal: 3, restSeconds: 120 };
export const DEFAULT_TARGET = { sets: 3, reps: 8, kg: 0 };
// Daily calories and macros, weight goal and the inputs of the calorie calculator.
export const DEFAULT_NUTRITION = {
  calories: null,
  protein: null,
  carbs: null,
  fat: null,
  goalWeight: null,
  goalDate: null,
  startWeight: null,
  body: null,
};
export const MIN_WEIGHT = 20;
export const MAX_WEIGHT = 400;

const isDateKey = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
// A number rounded to one decimal in [0, max], or null for empty input.
const amount = (value, max) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * 10) / 10)) : null;
};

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

  // Body parts for a new catalog entry: the ones given (from the exercise library), else guessed.
  function partsOf(name, parts) {
    if (!parts || !PART_IDS.includes(parts.primary)) return guessBodyParts(name);
    return { primary: parts.primary, secondary: (parts.secondary ?? []).filter((p) => PART_IDS.includes(p) && p !== parts.primary) };
  }

  // Returns the id of the exercise with this name, adding it to the catalog if new.
  function ensureExercise(name, parts = null) {
    const clean = cleanName(name);
    if (!clean) return null;
    const existing = findExerciseIdByName(clean);
    if (existing) return existing;
    const id = newId();
    saveProfile({ exercises: { [id]: { name: clean, ...partsOf(clean, parts) } } });
    return id;
  }

  function targetFor(exId) {
    for (const day of getDays()) {
      const t = day.exercises.find((e) => e.exId === exId);
      if (t) return t;
    }
    return null;
  }

  // Best set per exercise from finished workouts, recomputed when workouts change.
  let recordsCache = null;
  function getRecords() {
    const workouts = getWorkouts();
    if (recordsCache?.workouts !== workouts) {
      const { records } = personalRecords(workouts);
      recordsCache = { workouts, byId: new Map(records.map((r) => [r.exId, r])) };
    }
    return recordsCache.byId;
  }

  // After a workout is finished, its day in the split takes the sets, reps and
  // weight just done, so the split always shows the latest numbers. Only for the
  // newest workout of that day: fixing an old one doesn't wind the split back.
  function updateSplitFrom(workout) {
    const day = getDays().find((d) => d.id === workout.dayId);
    if (!day) return;
    const newest = getWorkouts().find((w) => w.status === 'done' && w.dayId === day.id);
    if (newest?.id !== workout.id) return;
    let changed = false;
    const used = new Set();
    const exercises = day.exercises.map((t) => {
      const i = (workout.exercises ?? []).findIndex((ex, n) => !used.has(n) && ex.exId === t.exId);
      if (i < 0) return t;
      used.add(i);
      const next = targetFromSets(workout.exercises[i].sets);
      if (!next) return t;
      const updated = {
        ...t,
        sets: clampInt(next.sets, 1, 20),
        reps: clampInt(next.reps, 0, MAX_REPS),
        kg: Math.min(MAX_KG, Math.max(0, next.kg)),
      };
      if (updated.sets !== t.sets || updated.reps !== t.reps || updated.kg !== t.kg) changed = true;
      return updated;
    });
    if (changed) saveProfile({ days: daysCopy().map((d) => (d.id === day.id ? { ...d, exercises } : d)) });
  }

  // ---------- Food, weight and alerts: helpers ----------

  // Values computed from the month documents, recomputed only when they change.
  const memo = new Map();
  function fromMonths(key, compute) {
    const hit = memo.get(key);
    if (hit && hit.months === state.months) return hit.value;
    const value = compute(state.months);
    memo.set(key, { months: state.months, value });
    return value;
  }

  // Writes months[month][path...] = value, locally first; undefined removes it.
  function writeMonthValue(month, path, value) {
    const docData = { ...(state.months[month] ?? {}) };
    let parent = docData;
    for (const key of path.slice(0, -1)) {
      parent[key] = { ...(parent[key] ?? {}) };
      parent = parent[key];
    }
    const last = path[path.length - 1];
    if (value === undefined) delete parent[last];
    else parent[last] = clone(value);
    state.months = { ...state.months, [month]: docData };
    const patch = path.reduceRight((inner, key) => ({ [key]: inner }), value === undefined ? store.del() : clone(value));
    write(store.mergeMonth(month, patch));
    emit();
  }

  // Removes profile[field][key], locally first.
  function removeProfileKey(field, key) {
    const next = { ...(state.profile?.[field] ?? {}) };
    delete next[key];
    state.profile = { ...(state.profile ?? {}), [field]: next };
    write(store.mergeProfile({ [field]: { [key]: store.del() } }));
    emit();
  }

  function cleanFood(entry) {
    const food = {
      name: cleanName(entry.name, 60) || 'Food',
      meal: MEALS.some((m) => m.id === entry.meal) ? entry.meal : 'snack',
      kcal: amount(entry.kcal, 5000) ?? 0,
      protein: amount(entry.protein, 500) ?? 0,
      carbs: amount(entry.carbs, 1000) ?? 0,
      fat: amount(entry.fat, 500) ?? 0,
      servings: Math.min(20, Math.max(0.25, Math.round((Number(entry.servings) || 1) * 4) / 4)),
      at: Number(entry.at) || Date.now(),
    };
    if (entry.recipeId) food.recipeId = String(entry.recipeId);
    return food;
  }

  const getNutrition = () => ({ ...DEFAULT_NUTRITION, ...(state.profile?.nutrition ?? {}) });
  const getWeights = () => fromMonths('weights', weightSeries);
  const latestWeight = () => {
    const list = getWeights();
    return list[list.length - 1] ?? null;
  };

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

    // Rest between sets in seconds, 0 for no rest timer.
    setRestSeconds(value) {
      const restSeconds = clampInt(value, 0, 600);
      saveProfile({ settings: { restSeconds } });
      return restSeconds;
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

    // Adds several days at once (a ready-made program), after the current ones
    // or in place of them. Exercises are matched to the catalog by name, so
    // history carries over; new ones are added with their body parts. Starting
    // weights come from the last time each exercise was done.
    // templateDays: [{ name, exercises: [{ name, primary?, secondary?, sets, reps }] }]
    // Returns the new day ids.
    addDays(templateDays, { replace = false } = {}) {
      const catalogPatch = {};
      const ids = new Map(Object.entries(getCatalog()).map(([id, e]) => [e.name.toLowerCase(), id]));
      const days = replace ? [] : daysCopy();
      const added = [];
      for (const t of templateDays) {
        const name = cleanName(t.name);
        if (!name) continue;
        const exercises = [];
        for (const e of t.exercises ?? []) {
          const exName = cleanName(e.name);
          if (!exName) continue;
          let exId = ids.get(exName.toLowerCase());
          if (!exId) {
            exId = newId();
            ids.set(exName.toLowerCase(), exId);
            catalogPatch[exId] = { name: exName, ...partsOf(exName, e) };
          }
          const last = lastPerformance(getWorkouts(), exId);
          exercises.push({
            exId,
            sets: clampInt(e.sets ?? DEFAULT_TARGET.sets, 1, 20),
            reps: clampInt(e.reps ?? DEFAULT_TARGET.reps, 0, MAX_REPS),
            kg: last ? Math.min(MAX_KG, Math.max(0, last.sets[0].kg)) : 0,
          });
        }
        const day = { id: newId(), name, color: nextDayColor(days), exercises };
        days.push(day);
        added.push(day.id);
      }
      if (!added.length) return [];
      saveProfile({ exercises: catalogPatch, days });
      return added;
    },

    // Adds an exercise by name (reusing it if it already exists) with a starting target.
    // parts: { primary, secondary } for a new exercise, else they're guessed from the name.
    addExerciseToDay(dayId, name, parts = null) {
      const exId = ensureExercise(name, parts);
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

    // Best set ever for an exercise in finished workouts: { kg, reps, e1rm, date } or null.
    personalRecord(exId) {
      return getRecords().get(exId) ?? null;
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
      // A finished workout opened again to fix it keeps the time it first ended.
      const { reopened, ...rest } = workout;
      const finishedAt = reopened?.finishedAt ?? Date.now();
      this.saveWorkout({ ...rest, status: 'done', finishedAt });
      updateSplitFrom({ ...rest, status: 'done', finishedAt });
      // Saving merges into the stored workout, so the marker has to be removed by name.
      if (reopened !== undefined) write(store.mergeMonth(monthKey(workout.date), { workouts: { [workout.id]: { reopened: store.del() } } }));
    },

    // Opens a finished workout in the workout screen again, to fix or add sets.
    // Returns false while another workout is in progress.
    reopenWorkout(id) {
      if (this.getActiveWorkout()) return false;
      const workout = this.getWorkout(id);
      if (!workout || workout.status !== 'done') return false;
      const { finishedAt, ...rest } = workout;
      this.saveWorkout({ ...rest, status: 'active', reopened: { finishedAt: finishedAt ?? null } });
      return true;
    },

    deleteWorkout(workout) {
      const month = monthKey(workout.date);
      setLocalWorkout(month, workout.id, null);
      write(store.mergeMonth(month, { workouts: { [workout.id]: store.del() } }));
      emit();
    },

    // ---------- Daily goals ----------

    getNutrition,

    // Calories and macros for a day (empty macros filled in), or null without a calorie goal.
    getTargets() {
      return dayTargets(getNutrition(), latestWeight()?.kg ?? null);
    },

    // patch: any of calories, protein, carbs, fat (null clears) and body (calculator inputs).
    setNutrition(patch) {
      const clean = {};
      if ('calories' in patch) {
        const kcal = amount(patch.calories, 9000);
        clean.calories = kcal ? Math.max(800, Math.round(kcal)) : null;
      }
      for (const key of ['protein', 'carbs', 'fat']) {
        if (key in patch) {
          const grams = amount(patch[key], 1000);
          clean[key] = grams === null ? null : Math.round(grams);
        }
      }
      if (patch.body) {
        const { sex, age, cm, activity, aim } = patch.body;
        clean.body = { sex, age: amount(age, 120), cm: amount(cm, 250), activity, aim };
      }
      saveProfile({ nutrition: clean });
    },

    // ---------- Food log ----------

    getFoodDay(date) {
      return foodDay(state.months, date);
    },

    // entry: { name, meal, kcal, protein, carbs, fat (per serving), servings, recipeId? }
    addFood(date, entry) {
      if (!isDateKey(date)) return null;
      const id = newId();
      writeMonthValue(monthKey(date), ['food', date, id], cleanFood({ ...entry, at: Date.now() }));
      return id;
    },

    updateFood(date, id, patch) {
      const existing = foodDay(state.months, date).find((e) => e.id === id);
      if (!existing) return false;
      const { id: _id, ...rest } = existing;
      writeMonthValue(monthKey(date), ['food', date, id], cleanFood({ ...rest, ...patch, at: existing.at }));
      return true;
    },

    deleteFood(date, id) {
      if (!foodDay(state.months, date).some((e) => e.id === id)) return;
      writeMonthValue(monthKey(date), ['food', date, id], undefined);
    },

    // Puts back a removed entry (from getFoodDay) as it was, for Undo.
    restoreFood(date, entry) {
      if (!isDateKey(date) || !entry?.id) return;
      const { id, ...rest } = entry;
      writeMonthValue(monthKey(date), ['food', date, id], cleanFood(rest));
    },

    recentFoods(limit = 30, todayKey = dateKey()) {
      return fromMonths(`recent:${todayKey}:${limit}`, (months) => recentFoods(months, todayKey, limit));
    },

    // ---------- Body weight ----------

    getWeights,
    latestWeight,

    // Returns the saved weight, or null when it's out of range.
    setWeight(date, kg) {
      const value = Math.round(Number(kg) * 10) / 10;
      if (!isDateKey(date) || !Number.isFinite(value) || value < MIN_WEIGHT || value > MAX_WEIGHT) return null;
      writeMonthValue(monthKey(date), ['weights', date], value);
      const nutrition = getNutrition();
      if (nutrition.goalWeight && nutrition.startWeight == null) saveProfile({ nutrition: { startWeight: value } });
      return value;
    },

    deleteWeight(date) {
      if (!isDateKey(date)) return;
      if (state.months[monthKey(date)]?.weights?.[date] === undefined) return;
      writeMonthValue(monthKey(date), ['weights', date], undefined);
    },

    // The goal starts from today's latest weight. goalDate is optional ('YYYY-MM-DD' or null).
    setWeightGoal(goalWeight, goalDate = null) {
      const goal = Math.round(Number(goalWeight) * 10) / 10;
      if (!Number.isFinite(goal) || goal < MIN_WEIGHT || goal > MAX_WEIGHT) return false;
      saveProfile({
        nutrition: { goalWeight: goal, goalDate: isDateKey(goalDate) ? goalDate : null, startWeight: latestWeight()?.kg ?? null },
      });
      return true;
    },

    clearWeightGoal() {
      saveProfile({ nutrition: { goalWeight: null, goalDate: null, startWeight: null } });
    },

    // ---------- Meal alerts ----------

    // [{ id, time: 'HH:MM', what, recipeId, meal, days, on }], earliest first.
    getReminders() {
      return Object.entries(state.profile?.reminders ?? {})
        .filter(([, r]) => r && typeof r === 'object')
        .map(([id, r]) => ({ id, ...r }))
        .sort((a, b) => (parseTime(a.time) ?? 0) - (parseTime(b.time) ?? 0));
    },

    // Creates (no id) or replaces an alert. Returns its id, or null when the time is invalid.
    saveReminder(reminder) {
      const minutes = parseTime(reminder.time);
      if (minutes === null) return null;
      const id = reminder.id || newId();
      const days = [...new Set(reminder.days ?? ALL_DAYS)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
      const data = {
        time: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
        what: cleanName(reminder.what, 60),
        recipeId: reminder.recipeId ? String(reminder.recipeId) : null,
        meal: MEALS.some((m) => m.id === reminder.meal) ? reminder.meal : 'snack',
        days: days.length ? days : [...ALL_DAYS],
        on: reminder.on !== false,
      };
      saveProfile({ reminders: { [id]: data } });
      return id;
    },

    setReminderOn(id, on) {
      if (!state.profile?.reminders?.[id]) return;
      saveProfile({ reminders: { [id]: { on: Boolean(on) } } });
    },

    deleteReminder(id) {
      if (!state.profile?.reminders?.[id]) return;
      removeProfileKey('reminders', id);
    },

    // ---------- Saved recipes ----------

    getFavorites() {
      return state.profile?.favoriteRecipes ?? {};
    },

    isFavorite(recipeId) {
      return Boolean(state.profile?.favoriteRecipes?.[recipeId]);
    },

    // Returns true when the recipe is now saved.
    toggleFavorite(recipeId) {
      if (state.profile?.favoriteRecipes?.[recipeId]) {
        removeProfileKey('favoriteRecipes', recipeId);
        return false;
      }
      saveProfile({ favoriteRecipes: { [recipeId]: Date.now() } });
      return true;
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
