// Meal alerts while Gym Log is closed (Web Push). The app saves this phone's push
// address and a copy of each alert that's on (its next time and its text); a
// server function (functions/index.js) sends each alert when it's due.
// Setup: docs/push-setup.md.
import { vapidPublicKey } from '../firebase-config.js';
import { nextAlert } from './nutrition.js';
import { describeAlert, setPushHere, pushHere } from './reminders.js';

const MAX_TITLE = 120;
const MAX_BODY = 240;

export function pushConfigured() {
  return typeof vapidPublicKey === 'string' && vapidPublicKey.length > 40 && !vapidPublicKey.includes('YOUR_');
}

export function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

// The server's copy of each alert that's on, keyed by alert id.
export function pushAlertDocs(reminders, { timeZone = deviceTimeZone(), now = new Date(), describe = describeAlert } = {}) {
  const docs = {};
  for (const reminder of reminders) {
    if (!reminder.on || !reminder.days?.length) continue;
    const next = nextAlert([reminder], now);
    if (!next) continue;
    const { title, body, hash } = describe(reminder);
    docs[reminder.id] = {
      time: reminder.time,
      days: [...reminder.days].sort((a, b) => a - b),
      timeZone,
      title: title.slice(0, MAX_TITLE),
      body: body.slice(0, MAX_BODY),
      hash,
      nextAt: next.at,
    };
  }
  return docs;
}

// Same schedule and text? nextAt is left out: the server moves it on after each send.
const fingerprint = (a) => JSON.stringify([a.time, a.days, a.timeZone, a.title, a.body, a.hash]);

function keyBytes(base64url) {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function sameKey(buffer, bytes) {
  if (!buffer) return false;
  const a = new Uint8Array(buffer);
  return a.length === bytes.length && a.every((v, i) => v === bytes[i]);
}

async function deviceIdFor(endpoint) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(hash).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

function deviceLabel() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android phone';
  if (/iPhone|iPad/i.test(ua)) return 'iPhone';
  return 'Computer';
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker?.getRegistration?.();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

// store: push-store.js. repo: for the alerts. getSubscription: this browser's push subscription.
export function createPush({ store, repo, getSubscription = currentSubscription, timeZone = deviceTimeZone }) {
  const state = { devices: null, alerts: null, deviceId: null, error: null };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn(state));
  const onError = (err) => {
    console.error('Push data error', err);
    state.error = err;
    emit();
  };
  const write = (promise) => {
    promise.catch(onError);
  };

  // Keeps the server's copy of the alerts matching the app. With no phone signed
  // up for push, the copy is removed so the server has nothing to do.
  function sync() {
    if (!state.devices || !state.alerts) return;
    const wanted = Object.keys(state.devices).length ? pushAlertDocs(repo.getReminders(), { timeZone: timeZone() }) : {};
    for (const [id, data] of Object.entries(wanted)) {
      const current = state.alerts[id];
      if (!current || fingerprint(current) !== fingerprint(data)) write(store.saveAlert(id, data));
    }
    for (const [id, current] of Object.entries(state.alerts)) {
      // One-off messages (no days, like a test) are removed by the server once sent.
      if (!wanted[id] && current.days?.length) write(store.deleteAlert(id));
    }
  }

  async function saveDevice(subscription) {
    const { endpoint, keys } = subscription.toJSON();
    const id = await deviceIdFor(endpoint);
    state.deviceId = id;
    setPushHere(true);
    write(store.saveDevice(id, { endpoint, keys, device: deviceLabel(), updatedAt: new Date() }));
    emit();
    return id;
  }

  // On start: is this phone already signed up? Re-save it if the server dropped it.
  let checkedDevice = false;
  async function checkDevice() {
    if (checkedDevice || !state.devices) return;
    checkedDevice = true;
    let subscription = null;
    try {
      subscription = pushConfigured() ? await getSubscription() : null;
    } catch {
      subscription = null;
    }
    if (!subscription) {
      state.deviceId = null;
      setPushHere(false);
      emit();
      return;
    }
    const id = await deviceIdFor(subscription.endpoint);
    if (state.devices[id]) {
      state.deviceId = id;
      setPushHere(true);
      emit();
    } else {
      await saveDevice(subscription);
    }
  }

  const unsubscribers = [
    store.watchDevices((devices) => {
      state.devices = devices;
      checkDevice();
      sync();
      emit();
    }, onError),
    store.watchAlerts((alerts) => {
      state.alerts = alerts;
      sync();
      emit();
    }, onError),
  ];

  return {
    state,

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    sync,

    // 'unconfigured' (no key yet), 'unsupported', 'on' (this phone) or 'off'.
    status() {
      if (!pushConfigured()) return 'unconfigured';
      if (!pushSupported()) return 'unsupported';
      if (state.devices === null) return pushHere() ? 'on' : 'off';
      return state.deviceId && state.devices[state.deviceId] ? 'on' : 'off';
    },

    deviceCount() {
      return Object.keys(state.devices ?? {}).length;
    },

    // Asks for permission and signs this phone up. Resolves 'on', 'denied',
    // 'default' (permission dismissed) or 'unsupported'. Throws if the push service fails.
    async enable() {
      if (!pushConfigured() || !pushSupported()) return 'unsupported';
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return permission;
      const registration = await navigator.serviceWorker.ready;
      const key = keyBytes(vapidPublicKey);
      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !sameKey(subscription.options?.applicationServerKey, key)) {
        await subscription.unsubscribe(); // made with an old key: unusable
        subscription = null;
      }
      subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await saveDevice(subscription);
      sync();
      return 'on';
    },

    async disable() {
      try {
        const subscription = await getSubscription();
        await subscription?.unsubscribe();
      } catch {
        // Already gone: removing the saved address below is what matters.
      }
      if (state.deviceId) write(store.deleteDevice(state.deviceId));
      state.deviceId = null;
      setPushHere(false);
      emit();
    },

    // A one-off message through the server, to check the whole chain. Arrives within about a minute.
    sendTest() {
      const now = new Date();
      const id = `test-${now.getTime()}`;
      write(
        store.saveAlert(id, {
          time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
          days: [],
          timeZone: timeZone(),
          title: 'Test alert',
          body: 'Push works. Meal alerts will reach this phone even when Gym Log is closed.',
          hash: '#/alerts',
          nextAt: now,
        }),
      );
    },

    stop() {
      unsubscribers.forEach((fn) => fn());
      listeners.clear();
    },
  };
}
