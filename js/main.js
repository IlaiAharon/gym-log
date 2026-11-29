import { firebaseConfig } from '../firebase-config.js';
import { h, clear, toast, confirmDialog, ICONS } from './ui.js';
import * as home from './views/home.js';
import * as settings from './views/settings.js';

const VIEWS = [
  { id: 'home', label: 'Home', icon: ICONS.home, module: home },
  { id: 'settings', label: 'Settings', icon: ICONS.settings, module: settings },
];

const titleEl = document.getElementById('title');
const viewEl = document.getElementById('view');
const navEl = document.getElementById('nav');
const syncEl = document.getElementById('sync');
const bannerEl = document.getElementById('banner');

let fb = null; // firebase.js, loaded only when the config is filled in
let repo = null;
let user = null;
let cleanupView = null;
let swRegistration = null;

start();

async function start() {
  registerServiceWorker();
  if (Object.values(firebaseConfig).some((v) => String(v).includes('YOUR_'))) {
    showSetupNeeded();
    return;
  }
  let createFirestoreStore, createRepo;
  try {
    fb = await import('./firebase.js');
    ({ createFirestoreStore } = await import('./store.js'));
    ({ createRepo } = await import('./repo.js'));
  } catch (err) {
    console.error(err);
    showMessage(
      'Couldn’t load the app',
      'The first start needs internet to download the app. Connect once, then it works offline.',
    );
    return;
  }

  fb.onUserChanged((nextUser) => {
    repo?.stop();
    repo = null;
    user = nextUser;
    if (!user) {
      showSignIn();
      return;
    }
    repo = createRepo(createFirestoreStore(user.uid));
    repo.subscribe(updateSyncBadge);
    requestPersistentStorage();
    showApp();
  });

  window.addEventListener('online', updateSyncBadge);
  window.addEventListener('offline', updateSyncBadge);
  window.addEventListener('hashchange', () => user && renderRoute());
}

// ---------- Screens before sign-in ----------

function showChrome(visible) {
  navEl.hidden = !visible;
  syncEl.hidden = !visible;
  titleEl.hidden = !visible;
}

function showMessage(heading, body) {
  showChrome(false);
  cleanupView?.();
  cleanupView = null;
  clear(viewEl).append(
    h('section', { class: 'welcome' }, h('h1', { class: 'welcome-mark' }, heading), h('p', { class: 'welcome-line' }, body)),
  );
}

function showSetupNeeded() {
  showMessage(
    'Almost there',
    'Paste your Firebase web app settings into firebase-config.js, then publish the app again.',
  );
}

function showSignIn() {
  showChrome(false);
  cleanupView?.();
  cleanupView = null;
  const error = h('p', { class: 'welcome-error', role: 'alert' });
  const button = h(
    'button',
    {
      class: 'btn btn-big',
      type: 'button',
      onclick: async () => {
        error.textContent = '';
        button.disabled = true;
        try {
          await fb.signInWithGoogle();
        } catch (err) {
          error.textContent = signInErrorMessage(err);
        } finally {
          button.disabled = false;
        }
      },
    },
    'Sign in with Google',
  );
  clear(viewEl).append(
    h(
      'section',
      { class: 'welcome' },
      h('h1', { class: 'welcome-mark' }, 'Gym Log'),
      h('p', { class: 'welcome-line' }, 'Log every set, even with no signal. Your workouts sync to your Google account.'),
      h('div', { class: 'welcome-actions' }, error, button),
    ),
  );
}

function signInErrorMessage(err) {
  switch (err?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was closed before it finished. Tap the button to try again.';
    case 'auth/popup-blocked':
      return 'Chrome blocked the sign-in window. Allow pop-ups for this site, then try again.';
    case 'auth/network-request-failed':
      return 'Signing in needs internet. Connect and try again. After that, the app works offline.';
    case 'auth/unauthorized-domain':
      return 'This web address isn’t allowed to sign in yet. Add it under Authentication > Settings > Authorized domains in the Firebase console.';
    default:
      return `Sign-in didn’t work (${err?.code || err?.message || 'unknown error'}). Try again.`;
  }
}

// ---------- Signed-in app ----------

function showApp() {
  showChrome(true);
  clear(navEl).append(
    ...VIEWS.map((v) =>
      h(
        'a',
        { class: 'nav-item', href: `#/${v.id}`, dataset: { view: v.id } },
        h('span', { class: 'nav-icon', html: v.icon }),
        h('span', { class: 'nav-label' }, v.label),
      ),
    ),
  );
  renderRoute();
}

function currentViewId() {
  const id = location.hash.replace(/^#\/?/, '').split('/')[0];
  return VIEWS.some((v) => v.id === id) ? id : 'home';
}

function renderRoute() {
  const id = currentViewId();
  const view = VIEWS.find((v) => v.id === id);
  cleanupView?.();
  titleEl.textContent = view.module.title;
  for (const link of navEl.querySelectorAll('.nav-item')) {
    const active = link.dataset.view === id;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  clear(viewEl);
  viewEl.scrollTop = 0;
  const result = view.module.render(viewEl, { repo, user, signOut, checkForUpdate });
  cleanupView = typeof result === 'function' ? result : null;
}

function updateSyncBadge() {
  if (!repo) return;
  const pending = repo.hasPendingWrites();
  const online = navigator.onLine;
  let label = 'Synced';
  let tone = 'ok';
  if (pending) {
    label = online ? 'Syncing' : 'Pending';
    tone = 'pending';
  } else if (!online) {
    label = 'Offline, all saved';
    tone = 'offline';
  }
  if (repo.state.error?.code === 'permission-denied') {
    label = 'Sync blocked';
    tone = 'error';
  }
  syncEl.textContent = label;
  syncEl.dataset.tone = tone;
}

async function signOut() {
  if (repo.hasPendingWrites()) {
    if (navigator.onLine) {
      toast('Uploading your last changes…');
      const synced = await Promise.race([
        repo.waitForSync().then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
      ]);
      if (synced) {
        await fb.signOutUser();
        return;
      }
    }
    const confirmed = await confirmDialog({
      title: 'Some changes haven’t synced',
      body: 'They’re only on this phone. If you sign out now, they’ll be lost. Connect to the internet and wait for “Synced” first.',
      confirmLabel: 'Sign out anyway',
      cancelLabel: 'Stay signed in',
      danger: true,
    });
    if (!confirmed) return;
  } else {
    const confirmed = await confirmDialog({
      title: 'Sign out?',
      body: 'Your data stays in your account. Sign in again to see it.',
      confirmLabel: 'Sign out',
    });
    if (!confirmed) return;
  }
  await fb.signOutUser();
}

async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return;
  if (await navigator.storage.persisted()) return;
  await navigator.storage.persist();
}

// ---------- Service worker and updates ----------

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    swRegistration = await navigator.serviceWorker.register('./sw.js');
  } catch (err) {
    console.error('Service worker registration failed', err);
    return;
  }
  const showIfWaiting = () => {
    if (swRegistration.waiting && navigator.serviceWorker.controller) showUpdateBanner(swRegistration.waiting);
  };
  showIfWaiting();
  swRegistration.addEventListener('updatefound', () => {
    const worker = swRegistration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') showIfWaiting();
    });
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') swRegistration.update().catch(() => {});
  });
}

function showUpdateBanner(worker) {
  clear(bannerEl).append(
    h('p', { class: 'banner-text' }, 'A new version is ready.'),
    h(
      'button',
      { class: 'btn btn-small', type: 'button', onclick: () => worker.postMessage({ type: 'skipWaiting' }) },
      'Update now',
    ),
  );
  bannerEl.hidden = false;
}

async function checkForUpdate() {
  if (!swRegistration) {
    toast('Updates aren’t available in this browser.');
    return;
  }
  if (!navigator.onLine) {
    toast('Connect to the internet to check for updates.');
    return;
  }
  try {
    await swRegistration.update();
  } catch {
    toast('Couldn’t reach the update server. Try again later.');
    return;
  }
  if (swRegistration.installing || swRegistration.waiting) toast('Downloading the new version…');
  else toast('You have the latest version.');
}
