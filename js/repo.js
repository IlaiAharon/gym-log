// Data operations used by the UI. Works with any store that implements the
// interface in store.js (Firestore in the app, memory-store.js in tests).
import { clampInt } from './logic.js';

export const DEFAULT_SETTINGS = { weeklyGoal: 3, restSeconds: 120 };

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

  const onError = (err) => {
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
      state.loaded.months = true;
      state.pending.months = meta.pending;
      emit();
    }, onError),
  ];

  // Writes resolve only after the server confirms, which may be much later when
  // offline, so the UI never waits on them. Only real failures are reported.
  const write = (promise) => {
    promise.catch(onError);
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
      write(store.mergeProfile({ settings: { weeklyGoal } }));
      return weeklyGoal;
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
