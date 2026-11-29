// Stand-ins for js/firebase.js and js/store.js, used by tests/app.html so the
// real app can be tested without a Google account. Data is kept in
// localStorage so it survives reloads, like Firestore's offline cache.
import { createMemoryStore } from './memory-store.js';

const DATA_KEY = 'gymlog-test-data';
const SIGNED_OUT_KEY = 'gymlog-test-signed-out';
const user = { uid: 'test-user', displayName: 'Test Lifter', email: 'test@example.com' };

export function createFirestoreStore() {
  const store = createMemoryStore(JSON.parse(localStorage.getItem(DATA_KEY) || '{}'));
  const persist = (fn) => (...args) => {
    const result = fn(...args);
    localStorage.setItem(DATA_KEY, JSON.stringify(store.snapshot()));
    return result;
  };
  store.mergeProfile = persist(store.mergeProfile);
  store.mergeMonth = persist(store.mergeMonth);
  store.replaceAll = persist(store.replaceAll);
  window.testStore = store;
  return store;
}

export function onUserChanged(callback) {
  setTimeout(() => callback(localStorage.getItem(SIGNED_OUT_KEY) ? null : user));
  return () => {};
}

export async function signInWithGoogle() {
  localStorage.removeItem(SIGNED_OUT_KEY);
  location.reload();
}

export async function signOutUser() {
  localStorage.setItem(SIGNED_OUT_KEY, '1');
  location.reload();
}
