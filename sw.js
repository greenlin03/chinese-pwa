const CACHE_NAME = 'chinese-pwa-v1';
const ASSETS_TO_CACHE = [
  '/chinese-pwa/',
  '/chinese-pwa/index.html',
  '/chinese-pwa/style.css',
  '/chinese-pwa/app.js',
  '/chinese-pwa/manifest.json'
];

// Установка: кэшируем базовые файлы
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Активация: удаляем старые кэши, если имя изменится
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Перехват запросов: отдаем из кэша, если есть, иначе загружаем из сети
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});
