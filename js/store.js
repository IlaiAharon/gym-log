// Firestore backend. This is the only module that talks to the database.
// Layout:
//   users/{uid}                 profile: settings, exercise catalog, split, food goals,
//                               meal alerts, saved recipes
//   users/{uid}/months/{YYYY-MM} workouts, food log and body weight for that month
// tests/memory-store.js implements the same interface for tests.
import {
  db,
  doc,
  collection,
  onSnapshot,
  setDoc,
  writeBatch,
  deleteField,
  waitForPendingWrites,
} from './firebase.js';

const BATCH_LIMIT = 450; // Firestore allows 500 operations per batch.

export function createFirestoreStore(uid) {
  const userRef = doc(db, 'users', uid);
  const monthsRef = collection(db, 'users', uid, 'months');

  return {
    // Value that removes a field when passed to mergeProfile or mergeMonth.
    del: () => deleteField(),

    watchProfile(onData, onError) {
      return onSnapshot(
        userRef,
        { includeMetadataChanges: true },
        (snap) =>
          onData(snap.exists() ? snap.data() : null, {
            pending: snap.metadata.hasPendingWrites,
            fromCache: snap.metadata.fromCache,
          }),
        onError,
      );
    },

    watchMonths(onData, onError) {
      return onSnapshot(
        monthsRef,
        { includeMetadataChanges: true },
        (snap) => {
          const months = {};
          snap.forEach((d) => {
            months[d.id] = d.data();
          });
          onData(months, {
            pending: snap.metadata.hasPendingWrites,
            fromCache: snap.metadata.fromCache,
          });
        },
        onError,
      );
    },

    // Deep-merges data into the document. Arrays are replaced, not merged.
    mergeProfile(data) {
      return setDoc(userRef, data, { merge: true });
    },

    mergeMonth(monthId, data) {
      return setDoc(doc(monthsRef, monthId), data, { merge: true });
    },

    // Replaces everything: used by backup import.
    async replaceAll(profile, months, existingMonthIds) {
      const ops = [(b) => b.set(userRef, profile)];
      for (const [id, data] of Object.entries(months)) {
        ops.push((b) => b.set(doc(monthsRef, id), data));
      }
      for (const id of existingMonthIds) {
        if (!(id in months)) ops.push((b) => b.delete(doc(monthsRef, id)));
      }
      const commits = [];
      for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        ops.slice(i, i + BATCH_LIMIT).forEach((op) => op(batch));
        commits.push(batch.commit());
      }
      return Promise.all(commits);
    },

    // Resolves once every local change has reached the server.
    waitForSync() {
      return waitForPendingWrites(db);
    },
  };
}
