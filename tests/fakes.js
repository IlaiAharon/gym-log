// Stand-ins for js/firebase.js and js/store.js, used by tests/app.html so the
// real app can be tested without a Google account. Data is kept in
// localStorage so it survives reloads, like Firestore's offline cache.
import { createMemoryStore } from './memory-store.js';
import { demoSnapshot } from './demo-data.js';

const DATA_KEY = 'gymlog-test-data';
const SIGNED_OUT_KEY = 'gymlog-test-signed-out';
const user = { uid: 'test-user', displayName: 'Test Lifter', email: 'test@example.com' };

// tests/app.html?demo starts from the sample account in demo-data.js (?demo=workout: with a workout in progress).
const demo = new URLSearchParams(location.search).get('demo');
if (demo !== null) localStorage.setItem(DATA_KEY, JSON.stringify(demoSnapshot(new Date(), { active: demo === 'workout' })));
// ?look=violet or ?look=white picks Settings › Look before the app starts.
const look = new URLSearchParams(location.search).get('look');
if (look) {
  localStorage.setItem('look', look);
  // The app has already applied the stored look by the time this module loads.
  if (look === 'violet') document.documentElement.dataset.look = 'violet';
  else delete document.documentElement.dataset.look;
}
// ?paint=on draws the main buttons on a canvas, as in Samsung Internet (js/paint.js); ?paint=off stops it.
const paint = new URLSearchParams(location.search).get('paint');
if (paint === 'on') {
  localStorage.setItem('paint', 'on');
  // The app checked before this module ran, so start it here too (it only starts once).
  import('../js/paint.js').then((m) => m.startPainting());
} else if (paint === 'off') localStorage.removeItem('paint');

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

// How the test user signed in: 'google.com', 'apple.com' or 'password'.
const METHOD_KEY = 'gymlog-test-method';
const authError = (code) => Object.assign(new Error(code), { code });

function signInAs(method) {
  localStorage.setItem(METHOD_KEY, method);
  localStorage.removeItem(SIGNED_OUT_KEY);
  location.reload();
}

export async function signInWithGoogle() {
  signInAs('google.com');
}

export async function signInWithApple() {
  signInAs('apple.com');
}

// Password "wrong" fails, like a mistyped one; anything else signs in.
export async function signInWithEmail(email, password) {
  if (!email.includes('@')) throw authError('auth/invalid-email');
  if (password === 'wrong') throw authError('auth/invalid-credential');
  signInAs('password');
}

// taken@example.com already has an account.
export async function createEmailAccount(name, email, password) {
  if (!email.includes('@')) throw authError('auth/invalid-email');
  if (email === 'taken@example.com') throw authError('auth/email-already-in-use');
  if (password.length < 6) throw authError('auth/weak-password');
  signInAs('password');
}

export async function sendPasswordReset(email) {
  if (!email.includes('@')) throw authError('auth/invalid-email');
  window.testResetSentTo = email;
}

export async function signOutUser() {
  localStorage.setItem(SIGNED_OUT_KEY, '1');
  location.reload();
}

// ---------- Friends (stand-in for js/social-store.js) ----------
// Seeded with two friends, one incoming request and one stranger to search for.
const SOCIAL_KEY = 'gymlog-test-social';

function fakeProfile(uid, username, displayName, seed, power) {
  let x = seed;
  const rand = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  const days = {};
  const today = new Date();
  for (let i = 0; i < 371; i += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    if (rand() < 0.42) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days[key] = Math.round(6 + rand() * 24);
    }
  }
  const sunday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
  const start = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;
  return {
    uid,
    username,
    displayName,
    photoURL: null,
    updatedAt: Date.now(),
    days,
    radar: { chest: 20 + rand() * 30, back: 15 + rand() * 30, shoulders: 10 + rand() * 25, arms: 10 + rand() * 30, legs: 5 + rand() * 40, core: rand() * 20 },
    streak: { current: Math.round(rand() * 12), best: 14 },
    totalWorkouts: Object.keys(days).length,
    yearWorkouts: Object.keys(days).length,
    power,
    rank: power >= 2000 ? 'Elite' : power >= 1200 ? 'Steel' : 'Iron',
    week: { start, sets: Math.round(rand() * 60), workouts: Math.round(rand() * 4) },
    prs: [
      { exName: 'Bench press', kg: 90, reps: 5, e1rm: 105, date: start },
      { exName: 'Squat', kg: 120, reps: 3, e1rm: 132, date: '2026-10-02' },
    ],
    achievements: ['w1', 'w10', 'w50', 's4', 'pr1', 'bench60'],
  };
}

function seedSocial() {
  const maya = fakeProfile('u-maya', 'maya_lifts', 'Maya Cohen', 7, 2140);
  const dan = fakeProfile('u-dan', 'dan_strong', 'Dan Levi', 21, 1310);
  return {
    usernames: {
      maya_lifts: { uid: 'u-maya', displayName: 'Maya Cohen', photoURL: null },
      dan_strong: { uid: 'u-dan', displayName: 'Dan Levi', photoURL: null },
      noa_fit: { uid: 'u-noa', displayName: 'Noa Bar', photoURL: null },
      yoni: { uid: 'u-yoni', displayName: 'Yoni Mizrahi', photoURL: null },
    },
    profiles: { 'u-maya': maya, 'u-dan': dan, 'u-noa': fakeProfile('u-noa', 'noa_fit', 'Noa Bar', 3, 800), 'u-yoni': fakeProfile('u-yoni', 'yoni', 'Yoni Mizrahi', 11, 400) },
    friends: { [user.uid]: { 'u-maya': { since: 1 }, 'u-dan': { since: 2 } }, 'u-maya': { [user.uid]: { since: 1 } }, 'u-dan': { [user.uid]: { since: 2 } } },
    requests: {
      [`u-noa_${user.uid}`]: { from: 'u-noa', to: user.uid, fromName: 'Noa Bar', fromUsername: 'noa_fit', fromPhoto: null, createdAt: Date.now() },
    },
  };
}

export function createSocialStore() {
  const db = JSON.parse(localStorage.getItem(SOCIAL_KEY) || 'null') ?? seedSocial();
  const watchers = new Set();
  const save = () => {
    localStorage.setItem(SOCIAL_KEY, JSON.stringify(db));
    watchers.forEach((w) => w());
  };
  const watch = (read, onData, onError) => {
    const run = () => {
      try {
        onData(structuredClone(read()));
      } catch (err) {
        onError?.(err);
      }
    };
    watchers.add(run);
    setTimeout(run);
    return () => watchers.delete(run);
  };
  const isFriend = (a, b) => Boolean(db.friends[a]?.[b]);
  const denied = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
  window.testSocial = { db, save };

  return {
    async getUsername(name) {
      return db.usernames[name] ?? null;
    },
    async claimUsername(uid, name, oldName, card) {
      if (db.usernames[name] && db.usernames[name].uid !== uid) throw Object.assign(new Error('taken'), { code: 'taken' });
      db.usernames[name] = { uid, ...card };
      if (oldName && oldName !== name) delete db.usernames[oldName];
      db.profiles[uid] = { ...(db.profiles[uid] ?? {}), uid, username: name, ...card };
      save();
    },
    watchProfile(uid, onData, onError) {
      return watch(
        () => {
          if (uid !== user.uid && !isFriend(uid, user.uid)) throw denied();
          return db.profiles[uid] ?? null;
        },
        onData,
        onError,
      );
    },
    async writeProfile(uid, data) {
      db.profiles[uid] = structuredClone(data);
      save();
    },
    watchFriends(uid, onData, onError) {
      return watch(() => Object.entries(db.friends[uid] ?? {}).map(([id, v]) => ({ id, ...v })), onData, onError);
    },
    watchIncoming(uid, onData, onError) {
      return watch(() => Object.entries(db.requests).filter(([, r]) => r.to === uid).map(([id, r]) => ({ id, ...r })), onData, onError);
    },
    watchOutgoing(uid, onData, onError) {
      return watch(() => Object.entries(db.requests).filter(([, r]) => r.from === uid).map(([id, r]) => ({ id, ...r })), onData, onError);
    },
    async sendRequest(request) {
      db.requests[`${request.from}_${request.to}`] = request;
      save();
    },
    async acceptRequest(request) {
      const since = Date.now();
      (db.friends[request.to] ??= {})[request.from] = { since };
      (db.friends[request.from] ??= {})[request.to] = { since };
      delete db.requests[`${request.from}_${request.to}`];
      save();
    },
    async deleteRequest(request) {
      delete db.requests[`${request.from}_${request.to}`];
      save();
    },
    async unfriend(uid, friendUid) {
      delete db.friends[uid]?.[friendUid];
      delete db.friends[friendUid]?.[uid];
      save();
    },
  };
}

// ---------- Push (stand-in for js/push-store.js) ----------
// Kept in localStorage. window.testPush lets tests act as the server.
const PUSH_KEY = 'gymlog-test-push';

export function createPushStore() {
  const db = JSON.parse(localStorage.getItem(PUSH_KEY) || 'null') ?? { devices: {}, alerts: {} };
  const watchers = new Set();
  const save = () => {
    localStorage.setItem(PUSH_KEY, JSON.stringify(db));
    watchers.forEach((w) => w());
  };
  const watch = (read, onData) => {
    const run = () => onData(structuredClone(read()));
    watchers.add(run);
    setTimeout(run);
    return () => watchers.delete(run);
  };
  window.testPush = { db, save };
  return {
    watchDevices: (onData) => watch(() => db.devices, onData),
    watchAlerts: (onData) => watch(() => db.alerts, onData),
    async saveDevice(id, data) {
      db.devices[id] = structuredClone(data);
      save();
    },
    async deleteDevice(id) {
      delete db.devices[id];
      save();
    },
    async saveAlert(id, data) {
      db.alerts[id] = structuredClone(data);
      save();
    },
    async deleteAlert(id) {
      delete db.alerts[id];
      save();
    },
  };
}

// ---------- Deleting the account (stand-in for js/account-store.js) ----------
// window.testAccount.failNext = true makes the next deletion fail, to test the error screen.
window.testAccount = { failNext: false, confirmed: 0 };

export function createAccountStore(uid) {
  return {
    signInMethod: () => localStorage.getItem(METHOD_KEY) || 'google.com',
    async confirmIdentity(password) {
      if (this.signInMethod() === 'password' && password === 'wrong') throw authError('auth/invalid-credential');
      window.testAccount.confirmed += 1;
    },
    async deleteEverything() {
      if (window.testAccount.failNext) {
        window.testAccount.failNext = false;
        throw Object.assign(new Error('Test failure'), { code: 'test/failed' });
      }
      const social = JSON.parse(localStorage.getItem(SOCIAL_KEY) || 'null') ?? seedSocial();
      for (const [name, owner] of Object.entries(social.usernames)) if (owner.uid === uid) delete social.usernames[name];
      for (const [id, r] of Object.entries(social.requests)) if (r.from === uid || r.to === uid) delete social.requests[id];
      for (const friendUid of Object.keys(social.friends[uid] ?? {})) delete social.friends[friendUid]?.[uid];
      delete social.friends[uid];
      delete social.profiles[uid];
      localStorage.setItem(SOCIAL_KEY, JSON.stringify(social));
      localStorage.removeItem(PUSH_KEY);
      localStorage.removeItem(DATA_KEY);
      localStorage.setItem(SIGNED_OUT_KEY, '1');
    },
  };
}
