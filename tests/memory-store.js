// In-memory store with the same interface as js/store.js, for tests.
// setOnline(false) makes writes "pending" until setOnline(true), like Firestore offline.
const DELETE = Symbol('delete');

function clone(value) {
  return value === undefined ? undefined : structuredClone(value);
}

// Same semantics as Firestore setDoc(..., { merge: true }): nested objects merge,
// arrays and other values replace, DELETE removes the field.
function deepMerge(target, patch) {
  const result = { ...(target ?? {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === DELETE) delete result[key];
    else if (value && typeof value === 'object' && !Array.isArray(value)) result[key] = deepMerge(result[key], value);
    else result[key] = clone(value);
  }
  return result;
}

export function createMemoryStore(initial = {}) {
  let profile = clone(initial.profile) ?? null;
  let months = clone(initial.months) ?? {};
  let online = true;
  let pendingCount = 0;
  let flushWaiters = [];
  const profileWatchers = new Set();
  const monthWatchers = new Set();

  const meta = () => ({ pending: pendingCount > 0, fromCache: !online });
  // Like Firestore, only listeners of the changed document(s) are called.
  const notify = (which = 'both') => {
    if (which !== 'months') profileWatchers.forEach((fn) => fn(clone(profile), meta()));
    if (which !== 'profile') monthWatchers.forEach((fn) => fn(clone(months), meta()));
  };

  function commit(apply, which) {
    apply();
    const done = new Promise((resolve) => {
      if (online) resolve();
      else {
        pendingCount += 1;
        flushWaiters.push(resolve);
      }
    });
    notify(which);
    return done;
  }

  return {
    del: () => DELETE,

    watchProfile(onData) {
      profileWatchers.add(onData);
      onData(clone(profile), meta());
      return () => profileWatchers.delete(onData);
    },

    watchMonths(onData) {
      monthWatchers.add(onData);
      onData(clone(months), meta());
      return () => monthWatchers.delete(onData);
    },

    mergeProfile(data) {
      return commit(() => {
        profile = deepMerge(profile, data);
      }, 'profile');
    },

    mergeMonth(monthId, data) {
      return commit(() => {
        months = { ...months, [monthId]: deepMerge(months[monthId], data) };
      }, 'months');
    },

    replaceAll(nextProfile, nextMonths) {
      return commit(() => {
        profile = clone(nextProfile);
        months = clone(nextMonths);
      });
    },

    waitForSync() {
      if (pendingCount === 0) return Promise.resolve();
      return new Promise((resolve) => flushWaiters.push(resolve));
    },

    // Test controls
    setOnline(value) {
      online = value;
      if (online) {
        pendingCount = 0;
        const waiters = flushWaiters;
        flushWaiters = [];
        waiters.forEach((resolve) => resolve());
      }
      notify();
    },
    snapshot: () => ({ profile: clone(profile), months: clone(months) }),
  };
}
