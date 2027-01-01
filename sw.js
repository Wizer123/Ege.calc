const CACHE_NAME = 'ege-calc-v40001';
const ASSETS = ['./analytics.css?v=38','./analytics.js?v=38','./personal.css?v=37','./home-editor.js?v=37','./personal-plan.js?v=36','./plan-ui.js?v=36','./plan.css?v=36','./informatics-files.js?v=3901','./informatics-extra.js?v=39801','./informatics-data.js?v=39801','./informatics.js?v=39901','./trainer-insights.js?v=39901','./trainer-exam.js?v=39801','./trainer-runtime.js?v=39501','./trainer-editor.js?v=39701','./trainer-python.js?v=40001','./trainer.js?v=40001','./trainer.css?v=40001','./navigation.js?v=39801','./navigation.css?v=35','./choices.css?v=341','./choices.js?v=341','./python-templates.js?v=35','./updates.js?v=33','./practice.js?v=3301','./practice.css?v=33','./home.css?v=32','./diary.js?v=38','./diary.css?v=331','./prep.css?v=3001','./prep.js?v=39203','./journal.css?v=291','./journal.js?v=31','./compare.css?v=281','./compare.js?v=37','./simulator.js?v=35','./simulator.css?v=3001','./progress.js?v=38','./progress.css?v=38','./planner.js?v=38','./student.css?v=40001','./student-progress.js?v=40001','./student.js?v=40001','./ui.js?v=40001','./ui.css?v=38','./sync.js?v=33','./smart.js?v=40001','./smart.css?v=24home','./study.css?v=19', './study.js?v=38', './data/admission-2026.js?v=281', './data/uust-2026.js?v=1', './data/archive-2026.js?v=34', './data/branches-2026.js?v=34', './admission.js?v=34', './index.html', './manifest.json', './icon.svg', './look.css?v=3001', './look.js?v=37', './icon-192.png', './icon-512.png'];

// The root and deep links share one HTML fallback. Only immutable versioned
// URLs may reuse fresh responses from the browser's HTTP cache at install.
const versionedAssets=new Set(ASSETS.filter(p=>p.includes('?v=')).map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS.map(url => new Request(url, {cache: url.includes('?v=')?'default':'reload'}))))
  );
});

// Keep public catalog snapshots independent of the release of the app shell.
const CATALOG_CACHE='ege-calc-catalog-2026';
const catalogRoot=new URL('data/',self.registration.scope).href;
function isCatalog(url){
  return url.startsWith(catalogRoot) && /^[a-z0-9-]+\.json(?:\.gz)?$/.test(url.slice(catalogRoot.length));
}
async function upgradeCaches(){
  const catalog=await caches.open(CATALOG_CACHE);
  const names=(await caches.keys()).filter(name=>/^ege-calc-v\d+$/.test(name) && name!==CACHE_NAME);
  // Only migrate public catalog files. Newer, already cached responses take priority.
  for(const name of names.reverse()){
    try{
      const old=await caches.open(name);
      const requests=(await old.keys()).filter(req=>isCatalog(req.url));
      for(const req of requests){
        if(await catalog.match(req))continue;
        const response=await old.match(req);
        if(response?.ok)await catalog.put(req,response);
      }
      await caches.delete(name);
    }catch{
      // Retain the old snapshot if the device ran out of storage while copying it.
    }
  }
  await self.clients.claim();
}
self.addEventListener('activate', event => event.waitUntil(upgradeCaches()));

self.addEventListener('fetch', event => {
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  // Never use cached metadata as evidence that a new release is available.
  if(new URL(req.url).pathname===new URL('release.json',self.registration.scope).pathname)return;
  const navigation=req.mode==='navigate';
  if(navigation && ![self.registration.scope,new URL('index.html',self.registration.scope).href].includes(req.url.split('?')[0]))return;
  const fallback=new URL('index.html',self.registration.scope).href;
  const key=navigation?fallback:req;
  // Versioned assets are immutable within the active release.
  const versioned=versionedAssets.has(req.url);
  event.respondWith((async()=>{
    const catalog=isCatalog(req.url);
    const cache=await caches.open(catalog?CATALOG_CACHE:CACHE_NAME);
    if(versioned){
      const hit=await cache.match(key);
      if(hit)return hit;
    }
    try{
      const response=await fetch(req,{cache:'no-cache'});
      if((catalog || navigation) && response.status>=500){
        const hit=await cache.match(key);
        if(hit)return hit;
      }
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
