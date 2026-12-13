/* محفظتي — Service Worker
   غيّر رقم VERSION عند كل تحديث للتطبيق ليُحدَّث عند المستخدمين. */
const VERSION='v205';
const CACHE='mahfazati-'+VERSION;
const MAX_ENTRIES=40; // سقف احتياطي لعدد الملفات المخزَّنة (الطلبات ذات الروابط المتغيرة لا تُراكم ذاكرة بلا حد)
const CORE=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./apple-touch-icon.png'];
// ملفات القشرة الأساسية لا تُحذف أبدًا عند التقليم: المفاتيح مرتبة بترتيب الإضافة فكانت أقدمها (وهي ملفات CORE) أول ما يُحذف.
const CORE_PATHS=new Set(CORE.map(u=>new URL(u,self.location).pathname));
// الصفحة نفسها فقط: فتح manifest.json أو أيقونة مباشرةً لا يجوز أن يحلّ محل index.html في المخزن.
const SHELL_PATHS=new Set(['./','./index.html'].map(u=>new URL(u,self.location).pathname));
const trim=async c=>{try{const ks=await c.keys();if(ks.length<=MAX_ENTRIES)return;const ex=ks.filter(k=>{const u=new URL(k.url);return u.search||!CORE_PATHS.has(u.pathname)});const excess=ks.length-MAX_ENTRIES;for(let i=0;i<Math.min(excess,ex.length);i++)await c.delete(ex[i])}catch(_){}};
// cache:'reload' يتجاوز ذاكرة HTTP فلا يُخزَّن إصدار قديم من الصفحة عند التثبيت.
// index.html إلزامي؛ بقية الأصول اختيارية حتى لا يفشل التثبيت بسبب أيقونة مفقودة.
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(async c=>{
  // The offline document is required. If it cannot be fetched, fail this install
  // and keep the previous active worker/cache instead of deleting the working copy.
  await c.add(new Request('./index.html',{cache:'reload'}));
  // Icons/manifest are optional for installation; one missing decorative asset
  // must not prevent an otherwise valid update.
  await Promise.allSettled(CORE.filter(u=>u!=='./index.html').map(u=>c.add(new Request(u,{cache:'reload'}))));
  await self.skipWaiting();
}))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('mahfazati-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>{const np=self.registration.navigationPreload;return np?np.enable().catch(()=>{}):null}).then(()=>self.clients.claim()))});
const offline=()=>new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;padding:2rem"><h1>لا يوجد اتصال</h1><p>افتح التطبيق مرة واحدة متصلًا بالإنترنت ليُحفظ للعمل دون اتصال.</p></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
const cachedPage=async()=>{try{const c=await caches.open(CACHE);return(await c.match('./index.html',{ignoreSearch:true}))||(await c.match('./',{ignoreSearch:true}))||(await caches.match('./index.html',{ignoreSearch:true}))||(await caches.match('./',{ignoreSearch:true}))}catch(_){return null}};
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET'||req.cache==='no-store')return;
  // خلل معروف في أدوات المطور: only-if-cached يتطلب same-origin وإلا يفشل الطلب.
  if(req.cache==='only-if-cached'&&req.mode!=='same-origin')return;
  const url=new URL(req.url);
  if(url.protocol!=='http:'&&url.protocol!=='https:')return;
  if(req.mode==='navigate'){
    // الصفحة: الأحدث من الشبكة إن ردّت خلال 3 ثوانٍ وإلا النسخة المخزنة (تتجاهل ?a= و ?t=).
    // no-cache: يتحقق من الخادم (304 رخيص) بدل الاكتفاء بنسخة ذاكرة HTTP التي قد تبقى 10 دقائق.
    // Navigation Preload: الرد الذي بدأه المتصفح بالتوازي مع إقلاع العامل يُستخدم أولًا فتقصر مدة الفتح.
    // Promise.resolve().then: أي استثناء متزامن يتحول إلى رفض فيسقط الكود إلى النسخة المخزنة.
    // الطلب يُكمل في الخلفية ويحدّث المخزن حتى لو تأخر، والرد الخاطئ (404/500) لا يحلّ محل النسخة المخزنة.
    const isShell=url.origin===self.location.origin&&SHELL_PATHS.has(url.pathname);
    const net=Promise.resolve().then(async()=>{let p=null;try{p=await e.preloadResponse}catch(_){}return p||fetch(req,{cache:'no-cache'})}).then(r=>{if(isShell&&r&&r.ok&&!r.redirected){const cp=r.clone();caches.open(CACHE).then(c=>c.put('./index.html',cp)).catch(()=>{})}return r});
    e.waitUntil(net.catch(()=>{}));
    e.respondWith((async()=>{
      try{
        let tm;
        const r=await Promise.race([net,new Promise((_,no)=>{tm=setTimeout(()=>no(new Error('timeout')),3000)})]).finally(()=>clearTimeout(tm));
        if(r&&r.ok)return r;
        return (await cachedPage())||r;
      }catch(_){
        // انتهت مهلة الـ3 ثوانٍ أو فشلت الشبكة: النسخة المخزنة أولًا.
        const cp=await cachedPage();if(cp)return cp;
        // لا نسخة مخزنة (أول فتح على شبكة بطيئة): ننتظر الشبكة بدل عرض صفحة «لا يوجد اتصال» خطأً.
        try{const r=await net;if(r)return r}catch(_e){}
        return offline();
      }
    })());
    return}
  // ملفات البيانات (data/*.json): الشبكة أولًا حتى لا تُعرض نسخة قديمة بعد كل تحديث، والمخزنة فقط عند انقطاع الاتصال.
  if(url.origin===self.location.origin&&/\/data\/[^/]+\.json$/.test(url.pathname)&&!req.headers.has('range')){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE);
      try{const r=await fetch(req,{cache:'no-cache'});if(r&&r.status===200&&r.type==='basic'&&!r.redirected)c.put(req,r.clone()).then(()=>trim(c)).catch(()=>{});return r}
      catch(_){return (await c.match(req))||Response.error()}
    })());
    return}
  // الملفات المحلية فقط (Chart.js صار محليًا ولا اعتماد على CDN): من الذاكرة فورًا مع تحديثها بالخلفية.
  // نخزّن الردود الناجحة (ok) من نفس الأصل فقط — الردود المعتمة (opaque) ليست ok فلا تُخزَّن، وهي تُحسب كحصة تخزين كبيرة.
  if(url.origin===self.location.origin&&!url.pathname.endsWith('/sw.js')&&!req.headers.has('range')){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE),hit=await c.match(req);
      const net=fetch(req).then(r=>{if(r&&r.status===200&&r.type==='basic'&&!r.redirected)c.put(req,r.clone()).then(()=>trim(c)).catch(()=>{});return r}).catch(()=>null);
      if(hit){e.waitUntil(net);return hit}
      return (await net)||Response.error();
    })())}
});
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting()});