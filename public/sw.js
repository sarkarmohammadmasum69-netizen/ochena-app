'use strict';
/* Ochena service worker — app shell only.
   Caches static assets (CSS/JS/icons/manifest) so the installed app opens
   fast. NEVER caches API, /config, /health or any chat data: those always
   go to the network. HTML is network-first so updates arrive immediately. */
const CACHE = 'ochena-shell-v2-20261229';
const SHELL = [
  '/style.css?v=20261229-pwa2',
  '/app.js?v=20261229-pwa2',
  '/theme-init.js?v=20261229-pwa2',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Turnstile etc. untouched
  // Chat/API traffic is never cached and never served from cache.
  if (url.pathname.startsWith('/api/') || url.pathname === '/config' || url.pathname === '/health') return;

  if (req.mode === 'navigate') {
    // Network-first HTML: fresh page whenever online, cached copy only as
    // an offline fallback.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Static shell assets: cache-first, refreshed in the background.
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
