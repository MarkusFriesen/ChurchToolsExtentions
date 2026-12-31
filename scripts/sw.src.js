// Event Song service worker (source). `npm run build` turns this into public/sw.js with scripts/build-sw.mjs, which
// fills in the three `@build` lines: the build's version, its Next.js build ID and the list of files the Live
// section needs offline (its page shell, every /_next/static file, the manifest and the icons).
//
// - Install downloads that whole list into a cache named after the version. Any failed file fails the install, so a
//   worker never takes over with half a cache; the browser tries again on its next update check.
// - The old version's cache is deleted only when the new worker activates, i.e. after its own cache is complete.
// - A new version waits. It takes over when the app is next launched or when the person taps "Jetzt aktualisieren"
//   (src/lib/client/pwa.ts); it never reloads a page by itself while a song is open.
// - Opening Live never waits on the network: its shell comes from this version's cache. The other pages (Download,
//   settings, login) are rendered by the server and come from the network; without one, the Live shell is shown.
// - API calls are never cached here; the Live section keeps its data in IndexedDB.

const VERSION = 'dev'; // @build:VERSION
const BUILD_ID = ''; // @build:BUILD_ID
const PRECACHE = ['/live']; // @build:PRECACHE

const PREFIX = 'songs-';
const CACHE = PREFIX + VERSION;
const PRECACHED = new Set(PRECACHE);
const SHELL = '/live';
/** Parallel downloads during install: enough to be quick, few enough for a phone on poor Wi-Fi. */
const BATCH = 6;

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

async function precache() {
  // start clean: an earlier, failed attempt of this version may have left part of a cache
  await caches.delete(CACHE);
  const cache = await caches.open(CACHE);
  try {
    for (let i = 0; i < PRECACHE.length; i += BATCH) {
      await Promise.all(PRECACHE.slice(i, i + BATCH).map(async (url) => {
        // bypass the HTTP cache: the files must be the ones of this build
        let res = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
        if (!res.ok || res.type !== 'basic') throw new Error(`precache ${url}: HTTP ${res.status}`);
        if (url === SHELL) {
          const html = await res.clone().text();
          // the page must belong to this build, or its scripts would not be in this cache
          if (BUILD_ID && !html.includes(BUILD_ID)) throw new Error(`precache ${SHELL}: the server sent a page of another build`);
          // a redirected response cannot answer a page request (Safari refuses it)
          if (res.redirected) res = new Response(html, { status: res.status, headers: res.headers });
        }
        await cache.put(url, res);
      }));
    }
  } catch (err) {
    await caches.delete(CACHE);
    throw err; // fails the install: the current version stays in charge
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // this version's cache is complete (install succeeded), so the older ones can go
    for (const key of await caches.keys()) if (key !== CACHE && key.startsWith(PREFIX)) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'skip-waiting') self.skipWaiting();
});

function isStatic(url) {
  return url.pathname.startsWith('/_next/static/')
    || /^\/(icon-\d+|icon-maskable-\d+|apple-touch-icon)\.png$/.test(url.pathname) || url.pathname === '/manifest.webmanifest';
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(page(req, url));
    return;
  }
  if (PRECACHED.has(url.pathname + url.search) || isStatic(url)) event.respondWith(file(req));
});

/** Page requests: the Live shell at once from this version's cache; other pages from the network. */
async function page(req, url) {
  const cache = await caches.open(CACHE);
  if (url.pathname === SHELL) {
    const shell = await cache.match(SHELL);
    if (shell) return shell;
  }
  try {
    return await fetch(req);
  } catch {
    // offline: the Live section works with the saved events
    return (await cache.match(SHELL)) || (await caches.match(SHELL)) || Response.error();
  }
}

/** Static files: from the cache (they are part of the build), else from the network and kept. */
async function file(req) {
  const cache = await caches.open(CACHE);
  const hit = (await cache.match(req)) || (await caches.match(req));
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic' && res.status === 200) cache.put(req, res.clone()).catch(() => undefined);
  return res;
}
