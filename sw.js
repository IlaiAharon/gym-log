// Service worker: makes the app open offline and delivers updates.
// To ship an update, change VERSION. Phones download the new files in the
// background and show an "Update now" bar.
const VERSION = 'v22';
const CACHE = `gym-log-${VERSION}`;
// Recipe and exercise photos are kept as they're first seen, in a cache that
// survives app updates (it doesn't start with gym-log-), so they work offline afterwards.
const PHOTOS = 'recipe-photos';
const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/'; // keep in sync with js/firebase.js

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './firebase-config.js',
  './css/app.css',
  './js/main.js',
  './js/firebase.js',
  './js/store.js',
  './js/repo.js',
  './js/logic.js',
  './js/ui.js',
  './js/stats.js',
  './js/charts.js',
  './js/social.js',
  './js/social-store.js',
  './js/nutrition.js',
  './js/reminders.js',
  './js/push.js',
  './js/push-store.js',
  './js/recipes/index.js',
  './js/recipes/breakfast.js',
  './js/recipes/lunch.js',
  './js/recipes/dinner.js',
  './js/recipes/shakes.js',
  './js/recipes/snacks.js',
  './js/recipes/sweets.js',
  './js/training/exercises.js',
  './js/training/programs.js',
  './js/views/home.js',
  './js/views/split.js',
  './js/views/split-ui.js',
  './js/views/programs.js',
  './js/views/exercises.js',
  './js/views/workout.js',
  './js/views/settings.js',
  './js/views/profile.js',
  './js/views/food.js',
  './js/views/food-ui.js',
  './js/views/goals.js',
  './js/views/recipes.js',
  './js/views/weight.js',
  './js/views/alerts.js',
  './fonts/barlow-400.woff2',
  './fonts/barlow-600.woff2',
  './icons/glyph-192.png',
  './icons/glyph-512.png',
  './icons/logo-apple-180.png',
  `${SDK}firebase-app.js`,
  `${SDK}firebase-auth.js`,
  `${SDK}firebase-firestore.js`,
];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's HTTP cache so a new version gets fresh files.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('gym-log-') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'skipWaiting') self.skipWaiting();
});

// A meal alert pushed by the server (functions/index.js), which works while the
// app is closed. The message is { title, body, hash, tag }.
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch {
    message = { body: event.data?.text() ?? '' };
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Time to eat', {
      body: message.body || '',
      tag: message.tag || 'meal-alert',
      renotify: true,
      icon: new URL('icons/glyph-192.png', self.registration.scope).href,
      data: { hash: typeof message.hash === 'string' && message.hash.startsWith('#/') ? message.hash : '#/food' },
    }),
  );
});

// Tapping a meal alert: bring the app forward on the alert's screen (a recipe
// or the food log), or open it there if it isn't running.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const hash = event.notification.data?.hash || '#/food';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => w.url.startsWith(self.registration.scope));
      if (open) {
        await open.focus();
        open.postMessage({ type: 'open', hash });
        return;
      }
      await self.clients.openWindow(new URL(hash, self.registration.scope).href);
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  // Firestore and sign-in traffic goes straight to the network.
  if (!sameOrigin && !request.url.startsWith(SDK)) return;

  // The app uses #/ routes, so every app navigation is to the root page.
  const isAppPage = sameOrigin && new URL('./', self.location).pathname === url.pathname.replace(/index\.html$/, '');
  if (request.mode === 'navigate' && isAppPage) {
    event.respondWith(caches.match('./index.html').then((cached) => cached || fetch(request)));
    return;
  }
  if (sameOrigin && (url.pathname.includes('/img/recipes/') || url.pathname.includes('/img/exercises/'))) {
    event.respondWith(
      caches.open(PHOTOS).then(async (cache) => {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }
  event.respondWith(caches.match(request, { ignoreSearch: sameOrigin }).then((cached) => cached || fetch(request)));
});
