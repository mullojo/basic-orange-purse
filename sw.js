const offlinePage = './offline.html';
const build = 'local';
const cachePrefix = `basic-orange-purse-offline:${self.registration.scope}:`;
const cacheName = cachePrefix + build;
const legacyCache = 'basic-orange-purse-offline-v1:' + self.registration.scope;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.add(new Request(offlinePage, { cache: 'reload' }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const obsolete = keys.filter(key => key === legacyCache || (key.startsWith(cachePrefix) && key !== cacheName));
    await Promise.all(obsolete.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' ||
      ![self.registration.scope, new URL('index.html', self.registration.scope).href].includes(url.origin + url.pathname)) return;
  // The wallet bundle and all transaction requests use the normal network path.
  event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(offlinePage) || Response.error();
  }));
});
