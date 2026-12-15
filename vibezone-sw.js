
/* VibeZone offline app shell */
const CACHE_NAME = 'vibezone-offline-v1';
const APP_SHELL = ['./', './index.html'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    for (const path of APP_SHELL) {
      try {
        await cache.add(new Request(path, { cache: 'reload' }));
      } catch (error) {}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter(name =>
          name.startsWith('vibezone-offline-') &&
          name !== CACHE_NAME
        )
        .map(name => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const firebaseModule =
    url.hostname === 'www.gstatic.com' &&
    url.pathname.includes('/firebasejs/');

  const staticAsset =
    sameOrigin &&
    ['script', 'style', 'image', 'font'].includes(request.destination);

  const navigation = request.mode === 'navigate';

  if (!sameOrigin && !firebaseModule) return;

  if (navigation) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);

        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', response.clone());
        }

        return response;
      } catch (error) {
        return (
          await caches.match(request) ||
          await caches.match('./index.html') ||
          new Response(
            'VibeZone is not available offline yet. Connect once to prepare offline play.',
            {
              status: 503,
              headers: {
                'Content-Type': 'text/plain; charset=utf-8'
              }
            }
          )
        );
      }
    })());
    return;
  }

  if (staticAsset || firebaseModule) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);

      if (cached) {
        event.waitUntil(
          fetch(request)
            .then(response => {
              if (response && response.ok) {
                return cache.put(request, response.clone());
              }
            })
            .catch(() => {})
        );
        return cached;
      }

      try {
        const response = await fetch(request);

        if (response && response.ok) {
          await cache.put(request, response.clone());
        }

        return response;
      } catch (error) {
        return new Response('', {
          status: 504,
          statusText: 'Offline asset unavailable'
        });
      }
    })());
  }
});
