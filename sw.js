// Service worker: makes the app open offline and delivers updates.
// To ship an update, change VERSION, commit, then run python tools/versions.py
// and commit versions.json so the release shows up in Settings' version list.
// Phones download new files in the background and keep them next to the
// versions they already have. Nothing changes until the person taps "Update"
// (or picks a version in Settings), so updates are optional, and they can go
// back to any earlier release.
//
// An old app version can run under a newer worker, so keep the messages below
// ('getVersions', 'useVersion', 'installVersion', 'versions') working the same
// way in every release.
const VERSION = 'v36';
const CACHE = `gym-log-${VERSION}`;
// Versions before this one have no version switcher in Settings, so they get
// a small "Back to newest" bar added (VERSION_BAR below).
const SWITCHER_SINCE = 23;
// Every released version, made by tools/versions.py. Old versions are downloaded
// from GitHub at their commit when someone picks one.
const HISTORY = './versions.json';
// How many downloaded versions to keep (plus the one in use).
const KEEP = 5;
// Which version is in use and when each was downloaded. Its name doesn't start
// with gym-log-, so it's never mistaken for a version.
const META = 'app-versions';
const META_KEY = './__versions.json';
// Recipe and exercise photos are kept as they're first seen, in caches that
// survive app updates (they don't start with gym-log-), so they work offline afterwards.
const PHOTOS = 'recipe-photos';
// Exercise photos have their own cache. Change its number when photos are
// replaced at the same address, so phones drop the old ones and fetch the new.
// (Before 2 they were kept in PHOTOS.)
const EXERCISE_PHOTOS = 'exercise-photos-2';
const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/'; // keep in sync with js/firebase.js

const FILES = [
  './',
  './index.html',
  './privacy.html',
  './manifest.webmanifest',
  './firebase-config.js',
  './css/app.css',
  './js/main.js',
  './js/firebase.js',
  './js/store.js',
  './js/repo.js',
  './js/logic.js',
  './js/ui.js',
  './js/paint.js',
  './js/stats.js',
  './js/charts.js',
  './js/social.js',
  './js/social-store.js',
  './js/nutrition.js',
  './js/reminders.js',
  './js/push.js',
  './js/push-store.js',
  './js/account-store.js',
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
    .filter((v) => versionNumber(v) > 0)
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

// Keeps the version in use, the newest few and `also`; deletes the rest, so
// downloading old versions can't fill up the phone.
async function prune(meta, also = null) {
  const keep = new Set([meta.chosen || VERSION, VERSION, also, ...(await downloadedVersions()).slice(0, KEEP)]);
  const keys = await caches.keys();
  await Promise.all(
    keys.filter((k) => k.startsWith('gym-log-') && !keep.has(k.slice('gym-log-'.length))).map((k) => caches.delete(k)),
  );
  meta.downloaded = Object.fromEntries(Object.entries(meta.downloaded).filter(([v]) => keep.has(v)));
  await writeMeta(meta);
}

async function useVersion(version) {
  if (version === 'latest') version = (await downloadedVersions())[0] || VERSION;
  if (!versionNumber(version) || !(await caches.has(cacheName(version)))) return false;
  const meta = await readMeta();
  await writeMeta({ ...meta, chosen: version });
  return true;
}

// ---------- Downloading an old version ----------

const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
};
const typeOf = (path) => TYPES[path.split('?')[0].split('.').pop()] || 'application/octet-stream';

// Git's id for a file: SHA-1 of "blob <size>\0<bytes>".
async function gitBlobId(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const header = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(header.length + bytes.length);
  all.set(header);
  all.set(bytes, header.length);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// A file as it was at a commit: GitHub's raw files first, jsDelivr if that fails.
// Its contents must match the id versions.json lists for it, so neither source
// can hand the app anything but that exact file.
async function fileAt(repo, commit, path, expectedId) {
  const clean = path.replace(/^\.\//, '');
  const sources = [
    `https://raw.githubusercontent.com/${repo}/${commit}/${clean}`,
    `https://cdn.jsdelivr.net/gh/${repo}@${commit}/${clean}`,
  ];
  for (const source of sources) {
    try {
      const response = await fetch(source, { cache: 'no-cache' });
      if (!response.ok) continue;
      const blob = await response.blob();
      if (expectedId && (await gitBlobId(blob)) === expectedId) return blob;
    } catch {
      // try the next source
    }
  }
  throw new Error(`Couldn't download ${path}`);
}

// Adds the "Back to newest" bar to a version that has no switcher of its own.
function withVersionBar(html) {
  return html.replace('</body>', '    <script src="./__version-bar.js"></script>\n  </body>');
}

// Downloads every file of an old version into its own cache. Nothing is saved
// unless all of them arrive, so a version is either complete or absent.
async function installVersion(version) {
  if (await caches.has(cacheName(version))) return true;
  const history = await (await fetch(HISTORY, { cache: 'no-cache' })).json();
  const entry = history.versions.find((v) => v.version === version);
  if (!entry?.blobs) return false;
  // Reads this version's files without creating its cache if it's gone.
  const own = { match: (request) => caches.match(request, { cacheName: CACHE }) };
  const responses = await Promise.all(
    entry.files.map(async (path) => {
      const url = new URL(path, self.registration.scope).href;
      // Always today's Firebase settings: early versions shipped placeholders.
      if (path === './firebase-config.js') {
        return [url, (await own.match('./firebase-config.js')) ?? (await fetch('./firebase-config.js', { cache: 'no-cache' }))];
      }
      // The Firebase SDK and other full addresses are fetched as they are.
      if (/^https?:/.test(path)) return [url, await fetch(path, { cache: 'reload' })];
      const isPage = path === './' || path === './index.html';
      const file = isPage ? './index.html' : path;
      let body = await fileAt(history.repo, entry.commit, file, entry.blobs[file]);
      if (isPage && versionNumber(version) < SWITCHER_SINCE) body = withVersionBar(await body.text());
      const headers = { 'Content-Type': isPage ? TYPES.html : typeOf(path) };
      return [url, new Response(body, { headers })];
    }),
  );
  if (responses.some(([, response]) => !response?.ok)) return false;
  const cache = await caches.open(cacheName(version));
  await Promise.all(responses.map(([url, response]) => cache.put(url, response)));
  const meta = await readMeta();
  meta.downloaded[version] = Date.now();
  await prune(meta, version);
  return true;
}

// The bar shown on versions from before the switcher. Plain script, own styles,
// so it works whatever that version's code looks like.
const VERSION_BAR = `(() => {
  const bar = document.createElement('div');
  bar.setAttribute('role', 'status');
  bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top, 0px) + 6px);z-index:2147483647;display:flex;align-items:center;gap:10px;padding:6px 6px 6px 14px;border-radius:999px;background:#2a2340;color:#fff;font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 4px 16px rgb(0 0 0 / .4);white-space:nowrap';
  const label = document.createElement('span');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Back to newest';
  button.style.cssText = 'border:0;border-radius:999px;padding:7px 12px;background:#7241fd;color:#fff;font:inherit;cursor:pointer';
  button.onclick = async () => {
    button.disabled = true;
    const registration = await navigator.serviceWorker.ready;
    const channel = new MessageChannel();
    channel.port1.onmessage = () => location.reload();
    registration.active.postMessage({ type: 'useVersion', version: 'latest' }, [channel.port2]);
  };
  bar.append(label, button);
  navigator.serviceWorker.ready.then((registration) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => {
      label.textContent = 'Old version ' + String(event.data.current).replace(/^v/, '');
      document.body.append(bar);
    };
    registration.active.postMessage({ type: 'getVersions' }, [channel.port2]);
  });
})();
`;

async function tellClients() {
  const report = await versionsReport();
  const windows = await self.clients.matchAll({ type: 'window' });
  windows.forEach((w) => w.postMessage({ type: 'versions', ...report }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // cache: 'reload' skips the browser's HTTP cache so a new version gets fresh files.
      // Every file must arrive with something in it: the host once sent some
      // as empty files (v35), and a version saved like that can't open. If any
      // is missing or empty nothing is saved, and the phone tries again later.
      const responses = await Promise.all(
        FILES.map(async (url) => {
          const response = await fetch(new Request(url, { cache: 'reload' }));
          if (!response.ok) throw new Error(`${url}: ${response.status}`);
          if (!(await response.clone().blob()).size) throw new Error(`${url} came back empty`);
          return [url, response];
        }),
      );
      const cache = await caches.open(CACHE);
      await Promise.all(responses.map(([url, response]) => cache.put(url, response)));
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
      await dropBrokenVersions(meta);
      if (!meta.chosen || !(await caches.has(cacheName(meta.chosen)))) meta.chosen = VERSION;
      await prune(meta);
      await dropOldExercisePhotos();
      await self.clients.claim();
      await tellClients();
    })(),
  );
});

// Deletes saved versions that have an empty file (v35 on some phones), so a
// phone using one goes back to this version instead of a blank screen.
async function dropBrokenVersions(meta) {
  for (const version of await downloadedVersions()) {
    if (version === VERSION) continue;
    const cache = await caches.open(cacheName(version));
    let broken = false;
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      if (!response || !(await response.blob()).size) {
        broken = true;
        break;
      }
    }
    if (!broken) continue;
    await caches.delete(cacheName(version));
    delete meta.downloaded[version];
    if (meta.chosen === version) meta.chosen = null;
  }
}

// Removes exercise photos kept from before EXERCISE_PHOTOS last changed.
async function dropOldExercisePhotos() {
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith('exercise-photos-') && k !== EXERCISE_PHOTOS).map((k) => caches.delete(k)));
  if (!keys.includes(PHOTOS)) return;
  const photos = await caches.open(PHOTOS);
  const old = (await photos.keys()).filter((r) => new URL(r.url).pathname.includes('/img/exercises/'));
  await Promise.all(old.map((r) => photos.delete(r)));
}

self.addEventListener('message', (event) => {
  const { type, version } = event.data ?? {};
  const reply = (data) => (event.ports[0] ?? event.source)?.postMessage(data);
  // Sent by app versions from before optional updates, when "Update now" is tapped.
  if (type === 'skipWaiting') self.skipWaiting();
  if (type === 'getVersions') event.waitUntil(versionsReport().then(reply));
  if (type === 'useVersion') event.waitUntil(useVersion(version).then((ok) => reply({ ok })));
  if (type === 'installVersion') {
    event.waitUntil(
      installVersion(version).then(
        (ok) => reply({ ok }),
        () => reply({ ok: false }),
      ),
    );
  }
});

// Serve a file from the chosen version. A file it doesn't have comes from the
// network, or from any version as a last resort when offline.
async function fromChosen(request, options) {
  const version = await getChosen();
  // cacheName makes match look in that version only, without creating an empty
  // cache (caches.open would) if it's gone.
  const cached = await caches.match(request, { ...options, cacheName: cacheName(version) });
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
  if (sameOrigin && url.pathname === new URL('./__version-bar.js', self.location).pathname) {
    event.respondWith(new Response(VERSION_BAR, { headers: { 'Content-Type': TYPES.js } }));
    return;
  }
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
      caches.open(url.pathname.includes('/img/exercises/') ? EXERCISE_PHOTOS : PHOTOS).then(async (cache) => {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }
  if (sameOrigin && url.pathname === new URL(HISTORY, self.location).pathname) return;
  event.respondWith(fromChosen(request, { ignoreSearch: sameOrigin }));
});
