import { firebaseConfig } from '../firebase-config.js';
import { h, clear, toast, confirmDialog, ICONS } from './ui.js';
import * as home from './views/home.js';
import * as split from './views/split.js';
import * as workout from './views/workout.js';
import * as settings from './views/settings.js';
import * as profile from './views/profile.js';
import * as food from './views/food.js';
import * as goals from './views/goals.js';
import * as recipes from './views/recipes.js';
import * as weight from './views/weight.js';
import * as alerts from './views/alerts.js';
import { createMealAlerts } from './reminders.js';
import { createPush } from './push.js';

// Screens with a nav entry, then screens reached from inside the app.
const VIEWS = [
  { id: 'home', label: 'Home', icon: ICONS.home, module: home, nav: true },
  { id: 'split', label: 'Split', icon: ICONS.split, module: split, nav: true },
  { id: 'food', label: 'Food', icon: ICONS.food, module: food, nav: true },
  { id: 'profile', label: 'Profile', icon: ICONS.profile, module: profile, nav: true },
  { id: 'settings', module: settings, navAs: 'profile' },
  { id: 'add', module: profile.addView, navAs: 'profile' },
  { id: 'workout', module: workout, navAs: 'home' },
  { id: 'recipes', module: recipes, navAs: 'food' },
  { id: 'recipe', module: recipes.recipeView, navAs: 'food' },
  { id: 'weight', module: weight, navAs: 'food' },
  { id: 'alerts', module: alerts, navAs: 'food' },
  { id: 'goals', module: goals, navAs: 'food' },
];

const titleEl = document.getElementById('title');
const kickerEl = document.getElementById('kicker');
const viewEl = document.getElementById('view');
const navEl = document.getElementById('nav');
const syncEl = document.getElementById('sync');
const bannerEl = document.getElementById('banner');
const resumeEl = document.getElementById('resume');

// ---------- Clearing Android's status bar and button bar ----------
// Some Chrome builds draw installed apps under both system bars on Android 15
// while reporting the safe-area insets as 0. When the window is as tall as the
// whole screen and the insets are missing, reserve typical bar heights instead.
const STATUS_BAR_FALLBACK = 30; // px, Android status bar (24-32dp)
const BUTTON_BAR_FALLBACK = 48; // px, Android 3-button navigation bar (48dp)
const display = { insetTop: 0, insetBottom: 0, maxInsetBottom: 0, underBars: false, top: 0, bottom: 0 };

function fitSystemBars() {
  if (document.body.classList.contains('is-typing')) return; // the keyboard changes the window height
  const probe = h('div', {
    style:
      'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);' +
      'padding-left:env(safe-area-max-inset-bottom,0px)',
  });
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  display.insetTop = parseFloat(cs.paddingTop) || 0;
  display.insetBottom = parseFloat(cs.paddingBottom) || 0;
  display.maxInsetBottom = parseFloat(cs.paddingLeft) || 0;
  probe.remove();
  const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  display.underBars = installed && window.innerHeight >= screen.height - 2;
  display.top = display.underBars ? display.insetTop || STATUS_BAR_FALLBACK : 0;
  display.bottom = display.underBars ? Math.max(display.insetBottom, display.maxInsetBottom) || BUTTON_BAR_FALLBACK : 0;
  document.documentElement.style.setProperty('--sys-top', `${display.top}px`);
  document.documentElement.style.setProperty('--sys-bottom', `${display.bottom}px`);
}

// One line for Settings, so a screenshot shows what the phone reports.
function screenReport() {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return (
    `Window ${window.innerWidth}×${window.innerHeight}, screen ${screen.width}×${screen.height}. ` +
    `Safe areas ${display.insetTop}/${display.insetBottom} (max ${display.maxInsetBottom}). ` +
    `Bar space ${display.top}/${display.bottom}. Colour preference ${dark}.`
  );
}

// The opening logo animates and fades itself out in CSS; drop it once it's gone.
const introEl = document.getElementById('intro');
introEl?.addEventListener('animationend', (e) => {
  if (e.target === introEl) introEl.remove();
});

fitSystemBars();
let fitTimer;
window.addEventListener('resize', () => {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(fitSystemBars, 150);
});

// Hide the bottom nav while a field has the keyboard open, so the field has room.
document.addEventListener('focusin', (e) => {
  if (e.target.matches?.('.view input')) document.body.classList.add('is-typing');
});
document.addEventListener('focusout', () => {
  setTimeout(() => {
    if (!document.activeElement?.matches?.('.view input')) document.body.classList.remove('is-typing');
  });
});

let fb = null; // firebase.js, loaded only when the config is filled in
let repo = null;
let social = null;
let user = null;
let cleanupView = null;
let swRegistration = null;
let mealAlerts = null;
let push = null;

start();

async function start() {
  registerServiceWorker();
  if (Object.values(firebaseConfig).some((v) => String(v).includes('YOUR_'))) {
    showSetupNeeded();
    return;
  }
  let createFirestoreStore, createRepo, createSocialStore, createSocial, buildPublicProfile, createPushStore;
  try {
    fb = await import('./firebase.js');
    ({ createFirestoreStore } = await import('./store.js'));
    ({ createRepo } = await import('./repo.js'));
    ({ createSocialStore } = await import('./social-store.js'));
    ({ createPushStore } = await import('./push-store.js'));
    ({ createSocial } = await import('./social.js'));
    ({ buildPublicProfile } = await import('./stats.js'));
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
    social?.stop();
    social = null;
    mealAlerts?.stop();
    mealAlerts = null;
    push?.stop();
    push = null;
    clearTimeout(publishTimer);
    user = nextUser;
    if (!user) {
      showSignIn();
      return;
    }
    const current = createRepo(createFirestoreStore(user.uid));
    repo = current;
    const friends = createSocial(createSocialStore(), user);
    social = friends;
    let shown = false;
    showMessage('Loading your data…', '');
    current.subscribe(() => {
      updateSyncBadge();
      updateResumeBar();
      // Wait for the first read (from the offline cache when there's no signal).
      if (!shown && (current.isLoaded() || current.state.error)) {
        shown = true;
        current.tagUntaggedExercises();
        // Started only once alerts have loaded, so missed ones can be caught up.
        mealAlerts = createMealAlerts({ repo: current, getRegistration: () => swRegistration });
        push = createPush({ store: createPushStore(user.uid), repo: current });
        showApp();
      }
      if (repo === current) {
        mealAlerts?.update();
        push?.sync();
      }
      schedulePublish();
    });
    friends.subscribe(() => {
      updateFriendDot();
      schedulePublish();
    });
    requestPersistentStorage();
  });

  // Friends see a summary of your training. Rewritten shortly after anything changes.
  let publishTimer;
  function schedulePublish() {
    clearTimeout(publishTimer);
    publishTimer = setTimeout(() => {
      if (!repo?.isLoaded() || !social?.state.loadedMe || !social.username()) return;
      social.publish(
        buildPublicProfile({
          uid: user.uid,
          username: social.username(),
          displayName: user.displayName,
          photoURL: user.photoURL,
          stats: repo.getStats(),
        }),
      );
    }, 1500);
  }

  window.addEventListener('online', updateSyncBadge);
  window.addEventListener('offline', updateSyncBadge);
  window.addEventListener('hashchange', () => user && renderRoute());
}

// ---------- Screens before sign-in ----------

function showChrome(visible) {
  navEl.hidden = !visible;
  syncEl.hidden = !visible;
  titleEl.hidden = !visible;
  if (!visible) {
    kickerEl.hidden = true;
    resumeEl.hidden = true;
  }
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
    ...VIEWS.filter((v) => v.nav).map((v) =>
      h(
        'a',
        { class: 'nav-item', href: `#/${v.id}`, dataset: { view: v.id } },
        h('span', { class: 'nav-icon', html: v.icon }),
        h('span', { class: 'nav-label' }, v.label),
      ),
    ),
  );
  updateFriendDot();
  renderRoute();
}

// A dot on Profile while friend requests are waiting.
function updateFriendDot() {
  const link = navEl.querySelector('[data-view="profile"]');
  if (!link) return;
  const count = social?.state.incoming.length ?? 0;
  link.classList.toggle('has-dot', count > 0);
  link.setAttribute('aria-label', count ? `Profile, ${count} friend ${count === 1 ? 'request' : 'requests'}` : 'Profile');
}

// '#/split/abc' -> { id: 'split', params: ['abc'] }
function currentRoute() {
  const [id, ...params] = location.hash.replace(/^#\/?/, '').split('/');
  return VIEWS.some((v) => v.id === id) ? { id, params } : { id: 'home', params: [] };
}

function navigate(hash) {
  if (location.hash === hash) renderRoute();
  else location.hash = hash;
}

function renderRoute() {
  if (!repo) return;
  const { id, params } = currentRoute();
  const view = VIEWS.find((v) => v.id === id);
  cleanupView?.();
  cleanupView = null;
  const ctx = { repo, social, push, user, params, navigate, signOut, checkForUpdate, screenReport, getRegistration: () => swRegistration };
  // Each screen has a title and an optional small line above it. Views whose
  // title depends on data that arrives later call ctx.refreshTitle().
  const text = (value) => (typeof value === 'function' ? value(ctx) : value) ?? '';
  ctx.refreshTitle = () => {
    titleEl.textContent = text(view.module.title);
    kickerEl.textContent = text(view.module.kicker);
    kickerEl.hidden = !kickerEl.textContent;
  };
  ctx.refreshTitle();
  const navId = view.navAs ?? id;
  for (const link of navEl.querySelectorAll('.nav-item')) {
    const active = link.dataset.view === navId;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  clear(viewEl);
  viewEl.scrollTop = 0;
  const result = view.module.render(viewEl, ctx);
  cleanupView = typeof result === 'function' ? result : null;
  updateResumeBar();
}

// "Workout in progress" bar on screens other than the workout and Home (which has its own button).
function updateResumeBar() {
  const active = repo?.getActiveWorkout();
  const show = Boolean(active) && !navEl.hidden && !['workout', 'home'].includes(currentRoute().id);
  resumeEl.hidden = !show;
  if (!show) return;
  if (resumeEl.dataset.workout === `${active.id}:${active.dayName}`) return;
  resumeEl.dataset.workout = `${active.id}:${active.dayName}`;
  clear(resumeEl).append(
    h('p', { class: 'banner-text' }, `${active.dayName} in progress`),
    h('a', { class: 'btn btn-small', href: '#/workout' }, 'Resume'),
  );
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
  // Tapping a meal alert notification opens its screen (sw.js sends the address).
  navigator.serviceWorker.addEventListener('message', (event) => {
    const hash = event.data?.type === 'open' ? event.data.hash : null;
    if (typeof hash === 'string' && hash.startsWith('#/')) location.hash = hash;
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
