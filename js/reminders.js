// Meal alerts: shows a notification when an alert's time comes.
// Web apps can't schedule a notification ahead of time, so this runs in the
// page: alerts go off while Gym Log is open or still running in the
// background, and ones missed by up to an hour go off when it's opened again.
// On a phone signed up for push (push.js), the server sends them instead, even
// while the app is closed, and this stays quiet so nothing arrives twice.
import { alertTimes, nextAlert, mealName, formatKcal } from './nutrition.js';
import { getRecipe } from './recipes/index.js';
import { toast } from './ui.js';

const LAST_CHECK_KEY = 'gymlog-meal-alerts-checked';
const PUSH_HERE_KEY = 'gymlog-push-here';
const LATE_LIMIT = 60 * 60 * 1000; // alerts missed by more than an hour are skipped
const MAX_SLEEP = 15 * 60 * 1000; // re-check the clock at least this often

// Text for an alert's notification and where tapping it goes.
export function describeAlert(reminder) {
  const recipe = reminder.recipeId ? getRecipe(reminder.recipeId) : null;
  const meal = mealName(reminder.meal);
  const what = reminder.what || recipe?.name || meal;
  return {
    title: `Time to eat: ${what}`,
    body: recipe
      ? `${meal} · ${formatKcal(recipe.kcal)} kcal · ${recipe.protein} g protein. Tap for the recipe.`
      : `${meal}. Tap to log it.`,
    hash: recipe ? `#/recipe/${recipe.id}` : '#/food',
  };
}

export function notificationState() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission; // 'default', 'granted' or 'denied'
}

export async function showAlert(reminder, registration) {
  const { title, body, hash } = describeAlert(reminder);
  if (notificationState() === 'granted' && registration?.showNotification) {
    try {
      await registration.showNotification(title, {
        body,
        tag: `meal-${reminder.id}`,
        renotify: true,
        icon: new URL('icons/glyph-192.png', location.href).href,
        data: { hash },
      });
      return true;
    } catch (err) {
      console.error('Meal alert failed', err);
    }
  }
  if (document.visibilityState === 'visible') toast(title);
  return false;
}

// Whether this phone gets alerts by push from the server.
export function pushHere() {
  try {
    return localStorage.getItem(PUSH_HERE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPushHere(on) {
  try {
    if (on) localStorage.setItem(PUSH_HERE_KEY, '1');
    else localStorage.removeItem(PUSH_HERE_KEY);
  } catch {
    // Storage blocked: at worst an alert shows twice.
  }
}

function readLastCheck() {
  try {
    const value = Number(localStorage.getItem(LAST_CHECK_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeLastCheck(time) {
  try {
    localStorage.setItem(LAST_CHECK_KEY, String(time));
  } catch {
    // Private mode or storage blocked: alerts still go off while the app is open.
  }
}

// Starts watching the clock for repo's alerts. Call update() when data changes.
export function createMealAlerts({ repo, getRegistration }) {
  let timer = null;
  let stopped = false;
  let fingerprint = null;

  function check() {
    if (stopped) return;
    clearTimeout(timer);
    const now = Date.now();
    const last = readLastCheck() ?? now;
    const reminders = repo.getReminders();
    const from = Math.max(last, now - LATE_LIMIT);
    if (from < now && !pushHere()) {
      for (const { reminder } of alertTimes(reminders, new Date(from), new Date(now))) showAlert(reminder, getRegistration());
    }
    writeLastCheck(now);
    const next = nextAlert(reminders, new Date(now));
    if (next) timer = setTimeout(check, Math.min(MAX_SLEEP, Math.max(1000, next.at.getTime() - now + 500)));
  }

  const onVisibility = () => {
    if (document.visibilityState === 'visible') check();
  };
  document.addEventListener('visibilitychange', onVisibility);
  check();

  return {
    update() {
      const next = JSON.stringify(repo.getReminders());
      if (next === fingerprint) return;
      fingerprint = next;
      check();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
