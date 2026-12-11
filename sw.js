/* MindFlow Studio — service worker.
   Regla de cada ronda: subir CACHE y la marca de versión visible
   («MindFlow Studio vN · fecha» en la app) a la vez, o el móvil puede
   seguir sirviendo la versión vieja sin forma de saberlo. */
const CACHE = 'mindflow-studio-v1';
const LOCAL_FILES = ['./', './index.html', './app-core.js', './manifest.json', './icon.svg'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(LOCAL_FILES))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Firebase, Google Fonts, Tailwind y cualquier CDN: siempre por red.
  if (url.origin !== self.location.origin) return;

  // Network-first: la versión nueva gana; la caché es solo el respaldo offline.
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then(hit => {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'Sin conexión' });
        })
      )
  );
});
