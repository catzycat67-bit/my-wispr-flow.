const CACHE_NAME = 'flowvoice-shell-v4';
const PRECACHE_ASSETS = [
  './',
  './manifest.json',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_ASSETS.map((assetUrl) =>
            cache.add(new Request(assetUrl, { cache: 'reload' }))
          )
        )
      )
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes('googleapis.com') ||
    url.pathname.endsWith('/sw.js') ||
    url.pathname.startsWith('/_vercel/')
  ) {
    return;
  }

  const isNavigate = request.mode === 'navigate';
  const networkRequest = isNavigate ? new Request(request, { cache: 'no-cache' }) : request;

  // Network-first with ETag revalidation on HTML navigations and offline shell fallback
  event.respondWith(
    fetch(networkRequest)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          const shellClone = isNavigate ? response.clone() : null;
          caches
            .open(CACHE_NAME)
            .then((cache) => {
              cache.put(request, clone).catch(() => {});
              if (shellClone) {
                cache.put('./', shellClone).catch(() => {});
              }
            })
            .catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (isNavigate) {
          const shell = (await caches.match('./')) || (await caches.match('./index.html'));
          if (shell) return shell;
        }
        return Response.error();
      })
  );
});
