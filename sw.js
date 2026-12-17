/* محفظتي — Service Worker v338

   v338 — إشعارات دورة حياة التحديث والاتصال والمزامنة للتطبيق (Android Chrome / WebAPK).

   v334 — استقبال أرصدة رأس المال والرسوم والتوزيعات من بصيرة وحفظ رابط العودة السريع.

   v332 — مواءمة تواريخ جدول سداد العقار (أول قسط 2026-11-14 ومواعيد الصيانة والتشطيب والضريبة) تلقائيًا مع العقد.

   v331 — تحصين المزامنة الصامتة مع بصيرة (stocksInit) وتحسين عرض الالتزامات الصفرية في المركز المالي.

   v330 — التخزين «من الذاكرة أولًا» صار لملفات محفظتي الأساسية فقط، ومن ذاكرتها وحدها.

   v329 — موازنة الشبكات ذات العمودين عند وجود عنصر أخير فردي (.mf-pillars و .g و .ks) في جميع التبويبات.

   v328 — تحسين ترتيب خلية العائد (Dietz + خام) وتنسيق اتجاه التاريخ في بطاقات الفترات وموازنة الصف الأخير.

   v327 — إضافة قاعدة .sr-only لإخفاء النص الوصفي المكرر لقارئات الشاشة أعلى شلال الفترات.

   v326 — ضبط اتجاه الأرقام والنسب المئوية (خام، / 100، نسبة الانحراف، تحسّن التوازن) وإضافة وحدة ج.م لمبلغ التطهير.

   v325 — منع قص نص عائد السوق في بطاقة حول الزكاة وإظهاره في سطر مستقل واضح.

   v324 — توحيد إشارة نسبة حول الزكاة مع صافي النمو وإظهار عائد السوق بوضوح، ومنع قص «رجب 1448 هـ» و«شهادة فيصل» على الشاشات الضيقة.

   v323 — تمرير زر استعادة البداية مباشرة إلى قسم النسخ الاحتياطية، ومنع إرجاع HTML لطلبات الأصول غير المستندية دون اتصال.

   v322 — كارت «استعادة نسخة احتياطية» في شاشة البداية عندما يكون التطبيق فارغًا.

   غيّر رقم VERSION عند كل تحديث للتطبيق ليُحدَّث عند المستخدمين.
   يجب أن يكون اسم الملف على الخادم sw.js (حروف صغيرة) لأن التطبيق يسجّله بهذا الاسم.

   v321 — معالجة طلبات الخطوط دون اتصال بلا خطأ (Response.error بدل undefined)، وتقليم ذاكرة الخطوط، وتوافق رقم الإصدار مع رقم التطبيق.

   v286 — توضيح نسبة «أكبر محرّك» (السهم مقابل المساهمة) وزر صعود لا يحجب المحتوى.

   v285 — إعادة تضييق التقاط الواجهة (لا يخطف بصيرة) وإعادة مراقبة قناع الخصوصية للتغييرات المتداخلة.

   v284 — تحسين أداء التنقل بتقليل مراقبي DOM وتصحيح عرض عنوان الجدول (caption) في وضع البطاقات.

   v283 — تحصين التخزين المؤقت: حفظ الملفات داخل waitUntil حتى لا يُقطع، وعدم تخزين الاستجابات الجزئية (206).

   v282 — الأداء:
   • فتح التطبيق فورًا من الذاكرة المؤقتة (stale-while-revalidate) بدل انتظار تحميل ملف ~1.3MB من الشبكة في كل مرة.
     يُجلب التحديث في الخلفية ويظهر عند الفتح التالي.
   • العمل دون اتصال كما كان سابقًا. */
const VERSION = 'v338';
const CACHE = 'mahfazati--clean' + VERSION;
const MAX_ENTRIES = 50;
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

/* مفتاح موحّد لواجهة التطبيق: أي تنقل داخل النطاق (حتى مع ?t=ov أو ?v=...) يستخدم نفس النسخة المخزنة */
const SHELL = new URL('./index.html', self.registration.scope).href;
const SCOPE_PATH = new URL(self.registration.scope).pathname;

async function notifyClients(msg) {
  try {
    const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
    for (const c of clients) {
      try { c.postMessage(Object.assign({ version: VERSION, ts: Date.now() }, msg)); } catch (_) {}
    }
  } catch (_) {}
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data && event.data.type === 'GET_VERSION') {
    try {
      event.source && event.source.postMessage({ type: 'SW_VERSION', version: VERSION, ts: Date.now() });
    } catch (_) {}
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    notifyClients({ type: 'SW_UPDATE_DOWNLOADING' })
      .then(() => caches.open(CACHE))
      .then((cache) => Promise.allSettled(
        CORE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null))
      ))
      .then(async () => {
        /* تأكد من وجود نسخة الواجهة تحت المفتاح الموحّد حتى لو فشل './' أو './index.html' */
        try {
          const cache = await caches.open(CACHE);
          if (!(await cache.match(SHELL))) {
            const r = await fetch(SHELL, { cache: 'reload' });
            if (r && r.ok) await cache.put(SHELL, r.clone());
          }
        } catch (_) {}
      })
      .then(() => notifyClients({ type: 'SW_UPDATE_READY' }))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mahfazati-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => notifyClients({ type: 'SW_ACTIVATED' }))
  );
});

async function trimCache(cache) {
  const keys = await cache.keys();
  let remaining = keys.length;
  if (remaining <= MAX_ENTRIES) return;
  const corePaths = CORE.map((p) => p.replace('./', ''));
  for (const key of keys) {
    if (remaining <= MAX_ENTRIES) break;
    const isCore = key.url === SHELL || corePaths.some((p) => (p ? key.url.endsWith(p) : key.url.endsWith('/')));
    if (!isCore) {
      await cache.delete(key);
      remaining--;
    }
  }
}

function isShellRequest(url) {
  if (url.origin !== self.location.origin) return false;
  const p = url.pathname;
  /* واجهة محفظتي فقط: جذر نطاق الـ SW أو index.html في نفس المجلد — لا نخطف صفحات تطبيق آخر (بصيرة) */
  return p === SCOPE_PATH || p === SCOPE_PATH + 'index.html';
}

/* stale-while-revalidate للواجهة */
async function serveShell(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(SHELL);

  const revalidate = fetch(SHELL, { cache: 'no-cache' })
    .then(async (res) => {
      if (res && res.ok && res.type === 'basic') {
        const oldEtag = cached && cached.headers ? cached.headers.get('etag') : null;
        const newEtag = res.headers ? res.headers.get('etag') : null;
        const oldLen = cached && cached.headers ? cached.headers.get('content-length') : null;
        const newLen = res.headers ? res.headers.get('content-length') : null;
        const changed = !cached || (newEtag && oldEtag && newEtag !== oldEtag) || (newLen && oldLen && newLen !== oldLen);
        await cache.put(SHELL, res.clone());
        if (cached && changed) {
          notifyClients({ type: 'SW_SHELL_REFRESHED' });
        }
      }
      return res;
    })
    .catch(() => null);

  /* أبقِ العامل حيًّا حتى يكتمل التحديث في الخلفية */
  event.waitUntil(revalidate);

  if (cached) return cached;

  /* أول تشغيل بلا نسخة مخزنة: انتظر الشبكة */
  const fresh = await revalidate;
  if (fresh && fresh.ok) return fresh;
  return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (isShellRequest(url) && (req.mode === 'navigate' || url.pathname.endsWith('/index.html') || req.destination === 'document')) {
    event.respondWith(serveShell(event));
    return;
  }

  /* تنقل لمسار آخر داخل النطاق: الشبكة أولًا ثم الواجهة المخزنة دون اتصال */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match(SHELL)) || (await caches.match('./index.html')) || (await caches.match('./')) || Response.error())
    );
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req);
      const net = fetch(req).then(async (res) => {
        if (res && (res.status === 200 || res.type === 'opaque')) {
          await cache.put(req, res.clone());
          await trimCache(cache);
        }
        return res;
      }).catch(() => null);
      if (cached) { event.waitUntil(net); return cached; }
      /* دون اتصال وبلا نسخة مخزنة: خطأ شبكة صريح بدل قيمة undefined التي تُسقط respondWith */
      return (await net) || Response.error();
    })());
    return;
  }

  const isCoreAsset = CORE.some((p) => new URL(p, self.registration.scope).pathname === url.pathname);
  if (url.origin === self.location.origin && isCoreAsset) {
    event.respondWith(
      caches.open(CACHE).then((c) => c.match(req)).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            event.waitUntil(
              caches.open(CACHE).then(async (c) => {
                await c.put(req, copy);
                await trimCache(c);
              }).catch(() => null)
            );
          }
          return res;
        }).catch(() => Response.error());
      })
    );
  }
});