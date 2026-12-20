const CACHE_NAME = 'ege-calc-v24home';
const ASSETS = ['./progress.js?v=23stats','./progress.css?v=23stats','./planner.js?v=23','./ui.js?v=23','./ui.css?v=22n','./sync.js?v=23','./smart.js?v=24','./smart.css?v=24home','./study.css?v=19', './study.js?v=23stats', './data/admission-2026.js?v=24', './admission.js?v=24', './', './index.html', './manifest.json', './icon.svg', './look.css?v=24', './look.js?v=24', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS.map(url => new Request(url, {cache: 'reload'}))))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("ege-calc-") && k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request, {cache: 'no-cache'})
      .then(res => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
