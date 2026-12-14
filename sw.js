/* محفظتي — Service Worker
   غيّر رقم VERSION عند كل تحديث للتطبيق ليُحدَّث عند المستخدمين. */
const VERSION='v242';
const CACHE='mahfazati-'+VERSION;
const MAX_ENTRIES=40;
const CORE=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./apple-touch-icon.png'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE).catch(()=>{})).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys()
      .then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(r.mode==='navigate'||(u.origin===self.location.origin&&u.pathname.endsWith('index.html'))){
    e.respondWith(
      fetch(r).then(res=>{
        if(res&&res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp));}
        return res;
      }).catch(()=>caches.match(r).then(m=>m||caches.match('./index.html')))
    );
    return;
  }
  if(u.origin===self.location.origin){
    e.respondWith(
      caches.match(r).then(m=>m||fetch(r).then(res=>{
        if(res&&res.ok){
          const cp=res.clone();
          caches.open(CACHE).then(async c=>{
            await c.put(r,cp);
            const ks=await c.keys();
            if(ks.length>MAX_ENTRIES){
              for(const k of ks){
                if(!CORE.some(p=>k.url.endsWith(p.replace('./','')))){await c.delete(k);break;}
              }
            }
          });
        }
        return res;
      }))
    );
  }
});