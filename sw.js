// Service worker: makes the app open offline and delivers updates.
// To ship an update, change VERSION. Phones download the new files in the
// background and show an "Update now" bar.
const VERSION = 'v9';
const CACHE = `gym-log-${VERSION}`;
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
  './js/views/home.js',
  './js/views/split.js',
  './js/views/workout.js',
  './js/views/settings.js',
  './js/views/profile.js',
  './fonts/barlow-400.woff2',
  './fonts/barlow-600.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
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
  event.respondWith(caches.match(request, { ignoreSearch: sameOrigin }).then((cached) => cached || fetch(request)));
});
