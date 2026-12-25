const CACHE_NAME = 'ege-calc-v26';
const ASSETS = ['./simulator.js?v=26','./simulator.css?v=26','./progress.js?v=25','./progress.css?v=23stats','./planner.js?v=23','./ui.js?v=23','./ui.css?v=22n','./sync.js?v=23','./smart.js?v=25','./smart.css?v=24home','./study.css?v=19', './study.js?v=23stats', './data/admission-2026.js?v=24', './admission.js?v=25', './', './index.html', './manifest.json', './icon.svg', './look.css?v=25', './look.js?v=25', './icon-192.png', './icon-512.png'];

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
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  const navigation=req.mode==='navigate';
  if(navigation && ![self.registration.scope,new URL('index.html',self.registration.scope).href].includes(req.url.split('?')[0]))return;
  const fallback=new URL('index.html',self.registration.scope).href;
  const key=navigation?fallback:req;
  // Versioned assets are immutable within the active release.
  const versioned=ASSETS.some(path=>path.includes('?v=')&&new URL(path,self.registration.scope).href===req.url);
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    if(versioned){
      const hit=await cache.match(key);
      if(hit)return hit;
    }
    try{
      const response=await fetch(req,{cache:'no-cache'});
      if(response.ok && (!navigation || response.headers.get('content-type')?.includes('text/html'))){
        const copy=response.clone();
        event.waitUntil(cache.put(key,copy).catch(()=>{}));
      }
      return response;
    }catch(error){
      const hit=await cache.match(key);
      if(hit)return hit;
      throw error;
    }
  })());
});
