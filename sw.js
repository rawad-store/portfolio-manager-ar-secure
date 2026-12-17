/* محفظتي الاحترافية — Service Worker v378 (موحّد)
   Stale-While-Revalidate لملفات الواجهة + دعم ignoreSearch + Cache-First للخطوط والأيقونات */
const VERSION = 'v378';
const SW_VERSION = VERSION;
const CACHE_NAME = 'mahfazati-pro-shell-v378';
const BASE_URL = new URL('./', self.location.href);
const SCOPE_PATH = new URL(self.registration.scope).pathname;
const SHELL_PATHS = [
  './',
  './index.html',
  './hub.html',
  './daily.html',
  './journal.html',
  './real_return.html',
  './shared-format.js',
  './index-styles.css',
  './manifest.webmanifest',
  './hub-icon-192.png',
  './hub-icon-512.png',
  './hub-icon-maskable-512.png'
];
const SHELL_URLS = SHELL_PATHS.map((p) => new URL(p, BASE_URL).href);
const MAX_ENTRIES = 100;

async function notifyClients(msg) {
  try {
    const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
    for (const c of clients) {
      try { c.postMessage(Object.assign({ version: SW_VERSION, ts: Date.now() }, msg)); } catch (_) {}
    }
  } catch (_) {}
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_VERSION') {
    const payload = { type: 'SW_VERSION', version: SW_VERSION, cacheName: CACHE_NAME, ts: Date.now() };
    if (event.source && typeof event.source.postMessage === 'function') {
      try { event.source.postMessage(payload); } catch (_) {}
    } else {
      event.waitUntil(notifyClients(payload));
    }
  }
});

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  const keep = new Set(SHELL_URLS);
  const removable = keys.filter((k) => !keep.has(k.url));
  const excess = keys.length - MAX_ENTRIES;
  for (let i = 0; i < Math.min(excess, removable.length); i++) {
    await cache.delete(removable[i]);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    notifyClients({ type: 'SW_UPDATE_DOWNLOADING' })
      .then(() => caches.open(CACHE_NAME))
      .then((cache) => Promise.allSettled(
        SHELL_URLS.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => null))
      ))
      .then(() => notifyClients({ type: 'SW_UPDATE_READY' }))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('mahfazati-pro-shell-') && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
      .then(() => notifyClients({ type: 'SW_ACTIVATED' }))
  );
});

function isAppShell(req, url) {
  if (url.origin !== self.location.origin) return false;
  if (!url.pathname.startsWith(SCOPE_PATH)) return false;
  if (req.mode === 'navigate') return true;
  return /\/(index|hub|daily|journal|real_return)\.html$/.test(url.pathname) || url.pathname.endsWith('/');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (isAppShell(req, url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (c) => {
        const cached =
          (await c.match(req, { ignoreSearch: true })) ||
          (await c.match(url.pathname, { ignoreSearch: true })) ||
          null;
        const netPromise = fetch(req).then((res) => {
          if (res && res.status === 200 && !res.headers.has('Content-Range')) {
            const copy = res.clone();
            const newEtag = res.headers.get('etag') || '';
            const newLen = res.headers.get('content-length') || '';
            const prevEtag = cached ? (cached.headers.get('etag') || '') : '';
            const prevLen = cached ? (cached.headers.get('content-length') || '') : '';
            const cleanUrl = new URL(url.pathname, url.origin).href;
            event.waitUntil(
              c.put(cleanUrl, copy).then(() => trimCache(c)).then(() => {
                if (cached && ((newEtag && prevEtag && newEtag !== prevEtag) || (newLen && prevLen && newLen !== prevLen))) {
                  notifyClients({ type: 'SW_SHELL_REFRESHED', url: req.url });
                }
              }).catch(() => {})
            );
          }
          return res;
        }).catch(() => null);
        if (cached) {
          event.waitUntil(netPromise);
          return cached;
        }
        return (await netPromise) ||
          (await c.match('./hub.html')) ||
          (await c.match('./index.html')) ||
          (await c.match('./')) ||
          Response.error();
      })
    );
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const net = fetch(req).then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque')) {
            event.waitUntil(cache.put(req, res.clone()).then(() => trimCache(cache)).catch(() => {}));
          }
          return res;
        }).catch(() => cached || Response.error());
        return cached || net;
      })
    );
    return;
  }

  if (url.origin === self.location.origin && url.pathname.startsWith(SCOPE_PATH)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req).then((res) => {
        if (res && res.status === 200 && !res.headers.has('Content-Range')) {
          const copy = res.clone();
          event.waitUntil(
            caches.open(CACHE_NAME).then((c) => c.put(req, copy).then(() => trimCache(c))).catch(() => {})
          );
        }
        return res;
      }).catch(() => Response.error()))
    );
  }
});
