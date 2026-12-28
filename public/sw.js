const CACHE_NAME = 'martabak-gresik-v8'; // Increment version
const ASSETS = [
  '/',
  '/index.html',
  '/logo.webp',
  '/icon.webp',
  '/chef.ico',
  '/logo.ico',
  '/martabak.webp',
  '/martabak-320w.webp',
  '/martabak-640w.webp',
  '/martabak-960w.webp',
  '/terang-bulan.webp',
  '/terang-bulan-320w.webp',
  '/terang-bulan-640w.webp',
  '/terang-bulan-960w.webp',
  '/manifest.json',
  '/ariftitana.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.filter((cacheName) => cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // 1. Navigation requests (HTML shell) -> Network-First
  // This ensures we always get the latest version of the app from the server if online.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('/', responseToCache));
          return networkResponse;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Bypass caching for API requests to ensure real-time data
  if (url.pathname.startsWith('/api/')) {
    return; // Let the browser handle it directly
  }

  // Bypass caching for dev server modules so previews always reflect the latest code
  if (url.pathname.startsWith('/src/') || url.pathname.startsWith('/@') || url.pathname.startsWith('/node_modules/')) {
    return;
  }

  // 2. Static Assets -> Stale-While-Revalidate
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cachedResponse) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse;
        }

        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return networkResponse;
      }).catch(() => {
        // Fallback or just return undefined
      });

      return cachedResponse || fetchPromise;
    })
  );
});
