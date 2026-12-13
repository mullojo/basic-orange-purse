const offlinePage = './offline.html';
const cacheName = 'basic-orange-purse-offline-v1:' + self.registration.scope;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(new Request(offlinePage, { cache: 'reload' }))));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' ||
      ![self.registration.scope, new URL('index.html', self.registration.scope).href].includes(url.origin + url.pathname)) return;
  // The wallet bundle and all transaction requests use the normal network path.
  event.respondWith(fetch(event.request, { cache: 'no-cache' }).catch(async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(offlinePage) || Response.error();
  }));
});
