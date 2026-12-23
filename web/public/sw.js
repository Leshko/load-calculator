// Hand-over from the old stand-alone plate calculator, which registered a service worker at this
// address and served itself from a cache. Phones that still have it would never see the new app,
// so this replacement clears those caches, removes itself and reloads the page. The app's real
// service worker (ngsw-worker.js) takes over from there.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('load-calc')) await caches.delete(key);
      }
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: 'window' })) {
        client.navigate(client.url);
      }
    })(),
  );
});
