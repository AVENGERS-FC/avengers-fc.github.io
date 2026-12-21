/* AVENGERS — Service Worker
   - يخزّن واجهة التطبيق لفتح أسرع وعمل جزئي بدون إنترنت
   - لا يخزّن أي بيانات من Supabase (البيانات دائماً حيّة ومحمية) */
const CACHE = 'avengers-v2';
const SHELL = ['/', '/manifest.webmanifest', '/brand/logo.svg', '/icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Supabase وغيره: مباشرة من الشبكة
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/brand/')) {
    // ملفات ثابتة: من الذاكرة أولاً
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
    })));
    return;
  }
  // الصفحات: من الشبكة أولاً ثم الذاكرة عند انقطاع الإنترنت
  e.respondWith(fetch(e.request).then(res => {
    const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('/'))));
});

/* جاهز لإشعارات Web Push مستقبلاً (iOS 16.4+ عند تثبيت التطبيق على الشاشة الرئيسية) */
self.addEventListener('push', e => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.title || 'AVENGERS', { body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { link: d.link || '/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data?.link || '/'));
});
