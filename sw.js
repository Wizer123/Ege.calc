const CACHE_NAME = 'ege-calc-v22n';
const ASSETS = ['./ui.js?v=22m','./ui.css?v=22n','./sync.js?v=21','./smart.js?v=21ui','./smart.css?v=21blocks','./study.css?v=19', './study.js?v=22', './admission.js?v=191', './', './index.html', './manifest.json', './icon.svg', './look.css?v=d3e2e4db', './look.js?v=22', './icon-192.png', './icon-512.png'];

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
