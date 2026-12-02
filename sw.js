// Service worker: makes the app open offline and delivers updates.
// To ship an update, change VERSION. Phones download the new files in the
// background and keep them next to the versions they already have. Nothing
// changes until the person taps "Update" (or picks a version in Settings), so
// updates are optional and they can switch back to an older version.
//
// An old app version can run under a newer worker, so keep the messages below
// ('getVersions', 'useVersion', 'versions') working the same way in every release.
const VERSION = 'v23';
const CACHE = `gym-log-${VERSION}`;
// Versions before this one can't switch versions themselves, so they aren't offered.
const FIRST_SWITCHABLE = 23;
// How many downloaded versions to keep (plus the one in use).
const KEEP = 5;
// Which version is in use and when each was downloaded. Its name doesn't start
// with gym-log-, so it's never mistaken for a version.
const META = 'app-versions';
const META_KEY = './__versions.json';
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

// ---------- Versions ----------

const versionNumber = (version) => Number(String(version).replace(/^v/, '')) || 0;
const cacheName = (version) => `gym-log-${version}`;

async function readMeta() {
  const cached = await (await caches.open(META)).match(META_KEY);
  const meta = cached ? await cached.json().catch(() => null) : null;
  return { chosen: meta?.chosen ?? null, downloaded: meta?.downloaded ?? {} };
}

async function writeMeta(meta) {
  const body = JSON.stringify(meta);
  await (await caches.open(META)).put(META_KEY, new Response(body, { headers: { 'Content-Type': 'application/json' } }));
  chosenVersion = Promise.resolve(meta.chosen);
}

// The versions this phone has, newest first.
async function downloadedVersions() {
  const keys = await caches.keys();
  return keys
    .filter((k) => k.startsWith('gym-log-'))
    .map((k) => k.slice('gym-log-'.length))
    .filter((v) => versionNumber(v) >= FIRST_SWITCHABLE)
    .sort((a, b) => versionNumber(b) - versionNumber(a));
}

// The version the app runs, read once per worker start.
let chosenVersion = null;
function getChosen() {
  chosenVersion ??= readMeta().then((meta) => meta.chosen || VERSION);
  return chosenVersion;
}

async function versionsReport() {
  const [meta, versions] = await Promise.all([readMeta(), downloadedVersions()]);
  return {
    current: meta.chosen || VERSION,
    latest: versions[0] || VERSION,
    versions: versions.map((version) => ({ version, downloaded: meta.downloaded[version] ?? null })),
  };
}

async function useVersion(version) {
  if (version === 'latest') version = (await downloadedVersions())[0] || VERSION;
  if (versionNumber(version) < FIRST_SWITCHABLE || !(await caches.has(cacheName(version)))) return false;
  const meta = await readMeta();
  await writeMeta({ ...meta, chosen: version });
  return true;
}

async function tellClients() {
  const report = await versionsReport();
  const windows = await self.clients.matchAll({ type: 'window' });
  windows.forEach((w) => w.postMessage({ type: 'versions', ...report }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // cache: 'reload' skips the browser's HTTP cache so a new version gets fresh files.
      const cache = await caches.open(CACHE);
      await cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })));
      const meta = await readMeta();
      meta.downloaded[VERSION] ??= Date.now();
      await writeMeta(meta);
      // Once a version has been chosen, a new worker can take over straight away:
      // it keeps serving the chosen version, so the person sees no change.
      // Phones still on a version from before this (no choice saved) wait for
      // that version's own "Update now" bar, as before.
      if (meta.chosen) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const meta = await readMeta();
      if (!meta.chosen || !(await caches.has(cacheName(meta.chosen)))) meta.chosen = VERSION;
      // Keep the version in use and the newest few; drop the rest.
      const keep = new Set([meta.chosen, ...(await downloadedVersions()).slice(0, KEEP)]);
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('gym-log-') && !keep.has(k.slice('gym-log-'.length))).map((k) => caches.delete(k)),
      );
      meta.downloaded = Object.fromEntries(Object.entries(meta.downloaded).filter(([v]) => keep.has(v)));
      await writeMeta(meta);
      await self.clients.claim();
      await tellClients();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const { type, version } = event.data ?? {};
  const reply = (data) => (event.ports[0] ?? event.source)?.postMessage(data);
  // Sent by app versions from before optional updates, when "Update now" is tapped.
  if (type === 'skipWaiting') self.skipWaiting();
  if (type === 'getVersions') event.waitUntil(versionsReport().then(reply));
  if (type === 'useVersion') event.waitUntil(useVersion(version).then((ok) => reply({ ok })));
});

// Serve a file from the chosen version. A file it doesn't have comes from the
// network, or from any version as a last resort when offline.
async function fromChosen(request, options) {
  const version = await getChosen();
  const cache = await caches.open(cacheName(version));
  const cached = await cache.match(request, options);
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch (err) {
    const any = await caches.match(request, options);
    if (any) return any;
    throw err;
  }
}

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
    // A way out if a version won't open: add ?version=latest (or ?version=v23) to the address.
    const asked = url.searchParams.get('version');
    event.respondWith(
      (async () => {
        if (asked) await useVersion(asked);
        return fromChosen(new Request(new URL('./index.html', self.location).href));
      })(),
    );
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
  event.respondWith(fromChosen(request, { ignoreSearch: sameOrigin }));
});
