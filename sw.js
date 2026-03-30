// Версия кэша: меняйте при обновлении ресурсов
const CACHE_NAME = 'notes-app-v1';
const ASSETS = [
'/',
'/index.html',
'/style.css',
'/app.js',
'/manifest.json',
'/icons/favicon.ico',
'/icons/favicon-16x16.png',
'/icons/favicon-32x32.png',
'/icons/favicon-48x48.png',
'/icons/favicon-64x64.png',
'/icons/favicon-128x128.png',
'/icons/favicon-256x256.png',
'/icons/favicon-512x512.png'
];
// Статические ресурсы, которые нужно кэшировать при установке
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/app.js',
  // Google Fonts (если нужна офлайн-типографика)
  'https://fonts.googleapis.com/css2?family=Unbounded:wght@300;600;800&family=Onest:wght@300;400;500&display=swap'
];

// Кэшируем все статические ресурсы при первой установке
self.addEventListener('install', event => {
  console.log('[SW] Установка…');

  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[SW] Кэшируем ресурсы');
        // addAll падает если хотя бы один ресурс недоступен,
        // поэтому кэшируем каждый отдельно, игнорируя ошибки
        return Promise.allSettled(
          ASSETS_TO_CACHE.map(url => cache.add(url).catch(() => {
            console.warn('[SW] Не удалось закэшировать:', url);
          }))
        );
      })
      .then(() => {
        // Форсируем переход в активное состояние без ожидания закрытия вкладок
        return self.skipWaiting();
      })
  );
});

// Удаляем устаревшие кэши от предыдущих версий
self.addEventListener('activate', event => {
  console.log('[SW] Активация…');

  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(name => name !== CACHE_NAME) // все кэши кроме текущего
          .map(name => {
            console.log('[SW] Удаляем старый кэш:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      // Берём контроль над всеми вкладками немедленно
      return self.clients.claim();
    })
  );
});

// Стратегия: Cache First → Network Fallback
// Сначала ищем в кэше; если нет — идём в сеть и кэшируем ответ
self.addEventListener('fetch', event => {
  // Обрабатываем только GET-запросы
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      //Нашли в кэше — отдаём сразу
      if (cachedResponse) {
        return cachedResponse;
      }

      // Не в кэше — идём в сеть
      return fetch(event.request)
        .then(networkResponse => {
          // Кэшируем успешный ответ (не кэшируем ошибки и непрозрачные ответы)
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type !== 'opaque'
          ) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, responseToCache);
            });
          }

          return networkResponse;
        })
        .catch(() => {
          // Сеть недоступна и ресурс не закэширован
          // Для HTML-запросов отдаём главную страницу из кэша (App Shell)
          if (event.request.headers.get('accept')?.includes('text/html')) {
            return caches.match('/index.html');
          }
          // Для остальных — тихо завершаем
          return new Response('', { status: 408, statusText: 'Нет соединения' });
        });
    })
  );
});


// Принимаем команду SKIP_WAITING от страницы (для мгновенного обновления)
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});