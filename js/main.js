import { firebaseConfig, appleSignIn } from '../firebase-config.js';
import { h, clear, toast, confirmDialog, promptDialog, ICONS, applyLook } from './ui.js';
import { startPainting } from './paint.js';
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
import * as programs from './views/programs.js';
import * as exercises from './views/exercises.js';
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
  { id: 'programs', module: programs, navAs: 'split' },
  { id: 'exercises', module: exercises, navAs: 'split' },
  { id: 'recipes', module: recipes, navAs: 'food' },
  { id: 'recipe', module: recipes.recipeView, navAs: 'food' },
  { id: 'weight', module: weight, navAs: 'food' },
  { id: 'alerts', module: alerts, navAs: 'food' },
  { id: 'goals', module: goals, navAs: 'food' },
];

applyLook();
startPainting();

const titleEl = document.getElementById('title');
const kickerEl = document.getElementById('kicker');
const viewEl = document.getElementById('view');
const navEl = document.getElementById('nav');
const syncEl = document.getElementById('sync');
const bannerEl = document.getElementById('banner');
const resumeEl = document.getElementById('resume');

// Fields that open the on-screen keyboard.
const TEXT_FIELD = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"]), textarea';
const isTextField = (el) => Boolean(el?.matches?.(TEXT_FIELD));

// ---------- Clearing Android's status bar and button bar ----------
// Some Chrome builds draw installed apps under both system bars on Android 15
// while reporting the safe-area insets as 0. When the window is as tall as the
// whole screen and the insets are missing, reserve typical bar heights instead.
const STATUS_BAR_FALLBACK = 30; // px, Android status bar (24-32dp)
const BUTTON_BAR_FALLBACK = 48; // px, Android 3-button navigation bar (48dp)
const display = { insetTop: 0, insetBottom: 0, maxInsetBottom: 0, underBars: false, top: 0, bottom: 0 };

function fitSystemBars() {
  // The keyboard changes the window height, so don't measure while it's up.
  if (document.body.classList.contains('is-typing') || isTextField(document.activeElement)) return;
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
    `Bar space ${display.top}/${display.bottom}. Colour preference ${dark}. ` +
    `Keyboard API ${vk ? 'yes' : 'no'}, last keyboard ${keyboard.last}.`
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
  if (!isTextField(e.target)) return;
  // Number fields: select what's there, so typing replaces it.
  if (e.target.matches('input[inputmode="decimal"], input[inputmode="numeric"]')) {
    const field = e.target;
    setTimeout(() => document.activeElement === field && field.select());
  }
  // Wait for the keyboard to finish opening, then make sure the field is visible.
  setTimeout(revealFocusedField, 350);
});
document.addEventListener('focusout', () => {
  setTimeout(() => {
    if (!document.activeElement?.matches?.('.view input')) document.body.classList.remove('is-typing');
  });
});

// ---------- On-screen keyboard ----------
// When the app is installed and drawn under Android's system bars, Chrome lays
// the keyboard over the page without shrinking it or telling the page through
// the usual window sizes, so fields near the bottom (and every bottom sheet)
// end up hidden behind it. So:
// 1. Where Chrome has the VirtualKeyboard API, take over placing things and
//    read the keyboard's exact size from it.
// 2. Otherwise, measure how much the visual viewport shrank.
// 3. If neither reports a keyboard, assume one covers the lower half and lift
//    sheets to the top of the screen, where nothing can cover them.
// The covered height goes into --kb, which the layout keeps clear of.
const vk = navigator.virtualKeyboard;
if (vk) {
  try {
    vk.overlaysContent = true;
  } catch {}
}
const keyboard = { height: 0, source: 'none', last: 'none yet' };
let heightBeforeTyping = window.innerHeight;
let guessTimer;

function measureKeyboard() {
  const viewHeight = document.documentElement.clientHeight;
  const rect = vk?.boundingRect;
  if (rect && rect.height > 0) {
    return { px: Math.round(rect.top > 0 ? viewHeight - rect.top : rect.height), source: 'keyboard API' };
  }
  const vv = window.visualViewport;
  if (vv && vv.scale < 1.05) {
    // Small differences are browser bars, not a keyboard.
    const covered = Math.round(viewHeight - vv.height - vv.offsetTop);
    if (covered > 120) return { px: covered, source: 'viewport' };
  }
  return { px: 0, source: 'none' };
}

function setKeyboard(px, source) {
  keyboard.source = source;
  document.body.classList.toggle('kb-guess', source === 'guess');
  if (px === keyboard.height) return;
  keyboard.height = px;
  if (px) keyboard.last = `${px}px from ${source}`;
  document.documentElement.style.setProperty('--kb', `${px}px`);
  document.body.classList.toggle('kb-open', px > 0);
  if (px) requestAnimationFrame(revealFocusedField);
}

function fitKeyboard() {
  if (!isTextField(document.activeElement)) {
    clearTimeout(guessTimer);
    setKeyboard(0, 'none');
    return;
  }
  const { px, source } = measureKeyboard();
  if (px) setKeyboard(px, source);
  else if (keyboard.source !== 'guess') setKeyboard(0, 'none');
}

// Nothing reported a keyboard a moment after a field got focus on a phone, and
// the window didn't shrink for it either: assume it covers the lower half.
function guessKeyboard() {
  if (!isTextField(document.activeElement) || keyboard.height) return;
  if (!matchMedia('(pointer: coarse)').matches) return;
  if (window.innerHeight < heightBeforeTyping - 120) return; // the page shrank: the browser handled it
  setKeyboard(Math.round(window.innerHeight * 0.5), 'guess');
}

vk?.addEventListener('geometrychange', fitKeyboard);
window.visualViewport?.addEventListener('resize', fitKeyboard);
window.visualViewport?.addEventListener('scroll', fitKeyboard);
document.addEventListener('focusin', (e) => {
  if (!isTextField(e.target)) return;
  if (!keyboard.height) heightBeforeTyping = window.innerHeight;
  setTimeout(fitKeyboard, 300);
  clearTimeout(guessTimer);
  guessTimer = setTimeout(guessKeyboard, 700);
});
document.addEventListener('focusout', () => setTimeout(fitKeyboard, 50));

// Scroll the focused field into view if the keyboard (or anything else) hides it.
function revealFocusedField() {
  const field = document.activeElement;
  if (!isTextField(field)) return;
  const vv = window.visualViewport;
  const visibleTop = vv ? vv.offsetTop : 0;
  const visibleBottom = Math.min(
    vv ? vv.offsetTop + vv.height : window.innerHeight,
    document.documentElement.clientHeight - keyboard.height,
  );
  const rect = field.getBoundingClientRect();
  const keybar = document.body.classList.contains('is-typing') && document.querySelector('.keybar');
  const margin = keybar ? 84 : 16; // room for the workout's keypad bar
  if (rect.top >= visibleTop + 8 && rect.bottom <= visibleBottom - margin) return;
  field.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

let fb = null; // firebase.js, loaded only when the config is filled in
let repo = null;
let social = null;
let user = null;
let cleanupView = null;
let swRegistration = null;
let mealAlerts = null;
let push = null;
let publishTimer;
let createAccountStore = null; // account-store.js, loaded with firebase.js
let deleting = false; // the sign-out at the end of deleting an account shows no sign-in screen
const PRIVACY_URL = new URL('../privacy.html', import.meta.url).href;

// Shown once on the sign-in screen after the account is deleted.
const DELETED_KEY = 'gymlog-account-deleted';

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
    ({ createAccountStore } = await import('./account-store.js'));
  } catch (err) {
    console.error(err);
    showMessage(
      'Couldn’t load the app',
      'The first start needs internet to download the app. Connect once, then it works offline.',
    );
    return;
  }

  fb.onUserChanged((nextUser) => {
    stopSession();
    user = nextUser;
    if (deleting) return;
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
  window.addEventListener('popstate', (e) => {
    const index = e.state?.screen;
    goingBack = typeof index === 'number' && index < screenIndex;
  });
}

// Stops everything that reads or writes the signed-in account.
function stopSession() {
  repo?.stop();
  repo = null;
  social?.stop();
  social = null;
  mealAlerts?.stop();
  mealAlerts = null;
  push?.stop();
  push = null;
  clearTimeout(publishTimer);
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
  const note = deletedNote();
  const error = h('p', { class: 'welcome-error', role: 'alert' });
  const actions = h('div', { class: 'welcome-actions' });
  const privacy = h('a', { class: 'welcome-link', href: PRIVACY_URL }, 'Privacy: what Gym Log keeps');

  // Runs a sign-in, showing what went wrong. While it runs, every button waits.
  const attempt = async (signIn) => {
    error.textContent = '';
    actions.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      await signIn();
    } catch (err) {
      error.textContent = signInErrorMessage(err);
    } finally {
      actions.querySelectorAll('button').forEach((b) => (b.disabled = false));
    }
  };

  function showChoices() {
    clear(actions).append(
      ...[
        note,
        error,
        h('button', { class: 'btn btn-big', type: 'button', onclick: () => attempt(() => fb.signInWithGoogle()) }, 'Sign in with Google'),
        appleSignIn &&
          h('button', { class: 'btn btn-big btn-tonal', type: 'button', onclick: () => attempt(() => fb.signInWithApple()) }, 'Sign in with Apple'),
        h('button', { class: 'btn btn-big btn-tonal', type: 'button', onclick: () => showEmail('signin') }, 'Use email instead'),
        privacy,
      ].filter(Boolean),
    );
  }

  // mode: 'signin' or 'create'.
  function showEmail(mode) {
    error.textContent = '';
    const creating = mode === 'create';
    const field = (label, attrs) => {
      const input = h('input', { class: 'field', required: true, ...attrs });
      return [h('label', { class: 'field-label' }, label, input), input];
    };
    const [nameLabel, name] = field('Your name (friends see it)', { type: 'text', autocomplete: 'name', maxlength: '60', autocapitalize: 'words' });
    const [emailLabel, email] = field('Email', { type: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false' });
    const [passwordLabel, password] = field(creating ? 'Password (at least 8 characters)' : 'Password', {
      type: 'password',
      autocomplete: creating ? 'new-password' : 'current-password',
      minlength: creating ? '8' : null,
    });
    const submit = h('button', { class: 'btn btn-big', type: 'submit' }, creating ? 'Create account' : 'Sign in');
    const form = h(
      'form',
      {
        class: 'welcome-form',
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          if (creating && !name.value.trim()) return showProblem(name, 'Type your name.');
          if (!email.value.trim()) return showProblem(email, 'Type your email.');
          if (!password.value) return showProblem(password, 'Type your password.');
          if (creating && password.value.length < 8) return showProblem(password, 'Use at least 8 characters for your password.');
          attempt(() =>
            creating
              ? fb.createEmailAccount(name.value.trim(), email.value.trim(), password.value)
              : fb.signInWithEmail(email.value.trim(), password.value),
          );
        },
      },
      creating && nameLabel,
      emailLabel,
      passwordLabel,
      error,
      submit,
    );
    const showProblem = (input, text) => {
      error.textContent = text;
      input.focus();
    };
    const resetPassword = async () => {
      if (!email.value.trim()) return showProblem(email, 'Type your email first, then tap “Forgot password?” again.');
      await attempt(async () => {
        await fb.sendPasswordReset(email.value.trim());
        toast('If that email has a Gym Log account, a reset link is on its way. Check your inbox.');
      });
    };
    clear(actions).append(
      ...[
        form,
        h(
          'button',
          { class: 'btn btn-quiet', type: 'button', onclick: () => showEmail(creating ? 'signin' : 'create') },
          creating ? 'I already have an account' : 'New here? Create an account',
        ),
        !creating && h('button', { class: 'btn btn-quiet', type: 'button', onclick: resetPassword }, 'Forgot password?'),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: showChoices }, 'Other ways to sign in'),
        privacy,
      ].filter(Boolean),
    );
    (creating ? name : email).focus();
  }

  showChoices();
  clear(viewEl).append(
    h(
      'section',
      { class: 'welcome' },
      h('h1', { class: 'welcome-mark' }, 'Gym Log'),
      h('p', { class: 'welcome-line' }, 'Log every set, even with no signal. Your workouts sync to your account.'),
      actions,
    ),
  );
}

function deletedNote() {
  if (!sessionStorage.getItem(DELETED_KEY)) return null;
  sessionStorage.removeItem(DELETED_KEY);
  return h('p', { class: 'welcome-note', role: 'status' }, 'Your account and everything in it was deleted.');
}

function signInErrorMessage(err) {
  switch (err?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was closed before it finished. Tap the button to try again.';
    case 'auth/popup-blocked':
      return 'The browser blocked the sign-in window. Allow pop-ups for this site, then try again.';
    case 'auth/network-request-failed':
      return 'Signing in needs internet. Connect and try again. After that, the app works offline.';
    case 'auth/user-mismatch':
      return 'That’s a different account. Use the one you signed in to Gym Log with.';
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Wrong email or password. Try again, or tap “Forgot password?”.';
    case 'auth/invalid-email':
      return 'That email address doesn’t look right.';
    case 'auth/missing-password':
      return 'Type your password.';
    case 'auth/weak-password':
      return 'Use at least 8 characters for your password.';
    case 'auth/email-already-in-use':
      return 'That email already has a Gym Log account. Sign in instead, with the button you used to sign up.';
    case 'auth/account-exists-with-different-credential':
      return 'That email already has a Gym Log account that signs in another way. Use the button you signed up with.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, or reset your password.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'This way of signing in isn’t switched on yet. Use another one.';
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
        { class: 'nav-item', href: `#/${v.id}`, dataset: { view: v.id }, onclick: (e) => tapNav(e, v.id) },
        h('span', { class: 'nav-icon', html: v.icon }),
        h('span', { class: 'nav-label' }, v.label),
      ),
    ),
  );
  updateFriendDot();
  renderRoute();
}

// Tapping the tab you're already on scrolls back to the top.
function tapNav(e, id) {
  if (currentRoute().id !== id || location.hash !== `#/${id}`) return;
  e.preventDefault();
  viewEl.scrollTo({ top: 0, behavior: 'smooth' });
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

// Going back returns to where you were scrolled on that screen.
// Each history entry is numbered, so a step back can be told from a new screen.
const scrollSpots = new Map();
let screenIndex = history.state?.screen ?? 0;
let goingBack = false;

function renderRoute() {
  if (!repo) return;
  scrollSpots.set(screenIndex, viewEl.scrollTop);
  if (typeof history.state?.screen !== 'number') history.replaceState({ ...history.state, screen: screenIndex + 1 }, '');
  const sameScreen = history.state.screen === screenIndex;
  screenIndex = history.state.screen;
  const restoreTo = goingBack || sameScreen ? scrollSpots.get(screenIndex) ?? 0 : 0;
  goingBack = false;
  const { id, params } = currentRoute();
  const view = VIEWS.find((v) => v.id === id);
  cleanupView?.();
  cleanupView = null;
  const ctx = { repo, social, push, user, params, navigate, signOut, deleteAccount, checkForUpdate, onVersionsChange, listVersions, switchVersion, screenReport, getRegistration: () => swRegistration };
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
  if (restoreTo) viewEl.scrollTop = restoreTo;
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
    h('p', { class: 'banner-text' }, active.reopened ? `Editing ${active.dayName}` : `${active.dayName} in progress`),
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

// Settings › Delete my account: every trace of it, from the server and this phone.
async function deleteAccount() {
  if (!navigator.onLine) {
    toast('Deleting your account needs internet. Connect and try again.');
    return;
  }
  const account = createAccountStore(user.uid);
  const method = account.signInMethod();
  const how = { password: 'You’ll type your password', 'apple.com': 'Apple will ask you to sign in once more' }[method] ?? 'Google will ask you to sign in once more';
  const confirmed = await confirmDialog({
    title: 'Delete your account?',
    body:
      'This deletes your workouts, food log, body weight, goals, meal alerts, @username, friends and the summary they see, ' +
      `on every phone, and your Gym Log sign-in. It can’t be undone. ${how} to confirm.`,
    confirmLabel: 'Delete everything',
    danger: true,
  });
  if (!confirmed) return;
  let password;
  if (method === 'password') {
    password = await promptDialog({ title: 'Type your password', label: 'Password', type: 'password', autocomplete: 'current-password', confirmLabel: 'Delete everything' });
    if (!password) return;
  }
  try {
    // Straight after the tap: a sign-in window opened later is blocked.
    await account.confirmIdentity(password);
  } catch (err) {
    const wrongPassword = ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password'].includes(err?.code);
    toast(`Nothing was deleted. ${wrongPassword ? 'That password isn’t right.' : signInErrorMessage(err)}`);
    return;
  }
  showMessage('Deleting your account…', 'Keep Gym Log open. This takes a few seconds.');
  deleting = true;
  stopSession();
  try {
    const subscription = await swRegistration?.pushManager?.getSubscription();
    await subscription?.unsubscribe();
  } catch {
    // The server copy of the push address is deleted either way.
  }
  try {
    await account.deleteEverything();
  } catch (err) {
    console.error('Account deletion failed', err);
    showMessage(
      'Your account wasn’t fully deleted',
      `Something went wrong (${err?.code || err?.message || 'unknown error'}). Reopen Gym Log and try again from Settings.`,
    );
    deleting = false;
    viewEl.querySelector('.welcome').append(h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Reopen Gym Log'));
    return;
  }
  for (const key of ['gymlog-push-here', 'gymlog-meal-alerts-checked']) localStorage.removeItem(key);
  sessionStorage.setItem(DELETED_KEY, '1');
  location.replace(location.pathname);
}

async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return;
  if (await navigator.storage.persisted()) return;
  await navigator.storage.persist();
}

// ---------- Service worker and updates ----------

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // ?version=… in the address picks a version (handled in sw.js); tidy it away.
  const address = new URL(location.href);
  if (address.searchParams.has('version')) {
    address.searchParams.delete('version');
    history.replaceState(history.state, '', address.href);
  }
  try {
    swRegistration = await navigator.serviceWorker.register('./sw.js');
  } catch (err) {
    console.error('Service worker registration failed', err);
    return;
  }
  navigator.serviceWorker.addEventListener('message', (event) => {
    // Tapping a meal alert notification opens its screen (sw.js sends the address).
    const hash = event.data?.type === 'open' ? event.data.hash : null;
    if (typeof hash === 'string' && hash.startsWith('#/')) location.hash = hash;
    // A new version finished downloading.
    if (event.data?.type === 'versions') updateVersions(event.data);
  });
  // A new worker taking over keeps serving the version in use, so there's no
  // reload here: the app only changes when the person picks a version.
  navigator.serviceWorker.addEventListener('controllerchange', () => refreshVersions());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') swRegistration.update().catch(() => {});
  });
  refreshVersions();
}

// ---------- Versions ----------
// The phone keeps several downloaded versions (sw.js). versionState is
// { current, latest, versions: [{ version, downloaded }] }, newest first.

let versionState = null;
const versionNumber = (version) => Number(String(version).replace(/^v/, '')) || 0;
const versionListeners = new Set();

function askWorker(message, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The app’s offline helper didn’t answer.')), timeout);
    navigator.serviceWorker.ready.then((registration) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        resolve(event.data);
      };
      registration.active.postMessage(message, [channel.port2]);
    }, reject);
  });
}

async function refreshVersions() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    updateVersions(await askWorker({ type: 'getVersions' }));
  } catch (err) {
    console.warn(err);
  }
  return versionState;
}

function updateVersions({ current, latest, versions }) {
  versionState = { current, latest, versions };
  versionListeners.forEach((listener) => listener(versionState));
  const newer = versionNumber(latest) > versionNumber(current);
  if (newer && localStorage.getItem('skippedVersion') !== latest) showUpdateBanner(latest);
  else if (bannerEl.dataset.kind === 'update') hideUpdateBanner();
}

function onVersionsChange(listener) {
  versionListeners.add(listener);
  if (versionState) listener(versionState);
  else refreshVersions();
  return () => versionListeners.delete(listener);
}

// Every release (versions.json, made by tools/versions.py) plus whatever this
// phone has downloaded. Newest first: [{ version, summary, date, downloaded }].
// downloaded is when it was saved on this phone, or null if it needs the internet.
async function listVersions() {
  const state = versionState ?? (await refreshVersions());
  const saved = new Map((state?.versions ?? []).map((v) => [v.version, v.downloaded ?? 0]));
  let history = [];
  try {
    history = (await (await fetch(new URL('../versions.json', import.meta.url), { cache: 'no-cache' })).json()).versions;
  } catch {
    // Offline: only the downloaded versions can be offered.
  }
  const all = new Map(history.map((v) => [v.version, { version: v.version, summary: v.summary, date: v.date, downloaded: null }]));
  for (const [version, downloaded] of saved) {
    all.set(version, { ...(all.get(version) ?? { version, summary: '', date: null }), downloaded });
  }
  return [...all.values()].sort((a, b) => versionNumber(b.version) - versionNumber(a.version));
}

async function switchVersion(version) {
  const saved = versionState?.versions.some((v) => v.version === version);
  try {
    if (!saved) {
      toast(`Downloading version ${versionNumber(version)}…`);
      const { ok } = await askWorker({ type: 'installVersion', version }, 120000);
      if (!ok) throw new Error('download failed');
    }
    const { ok } = await askWorker({ type: 'useVersion', version });
    if (!ok) throw new Error('missing');
  } catch {
    toast(saved ? 'Couldn’t switch to that version.' : 'Couldn’t download that version. Check your connection and try again.');
    return;
  }
  location.reload();
}

function showUpdateBanner(latest) {
  bannerEl.dataset.kind = 'update';
  clear(bannerEl).append(
    h('p', { class: 'banner-text' }, `Version ${versionNumber(latest)} is ready.`),
    h(
      'div',
      { class: 'banner-actions' },
      h(
        'button',
        {
          class: 'btn btn-small btn-quiet',
          type: 'button',
          onclick: () => {
            // Not now: stop showing the bar for this version. Settings still offers it.
            localStorage.setItem('skippedVersion', latest);
            hideUpdateBanner();
          },
        },
        'Not now',
      ),
      h('button', { class: 'btn btn-small', type: 'button', onclick: () => switchVersion(latest) }, 'Update'),
    ),
  );
  bannerEl.hidden = false;
}

function hideUpdateBanner() {
  delete bannerEl.dataset.kind;
  bannerEl.hidden = true;
  clear(bannerEl);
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
  if (swRegistration.installing || swRegistration.waiting) {
    toast('Downloading the new version…');
    return;
  }
  const state = await refreshVersions();
  if (state && versionNumber(state.latest) > versionNumber(state.current)) toast(`Version ${versionNumber(state.latest)} is ready to use.`);
  else toast('You have the latest version.');
}
