// Halka service worker: yalnizca bildirimler (onbellek yok)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data?.text() };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || 'Halka', {
      body: d.body || '',
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag: d.tag,
      renotify: Boolean(d.tag),
      data: { url: d.url || '/' },
    }),
  );
});

// Bildirime dokununca: acik pencere varsa ona gec, yoksa uygulamayi ac
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const win = list.find((c) => 'focus' in c);
      if (win) return win.focus().then((w) => w?.navigate?.(url) ?? w);
      return self.clients.openWindow(url);
    }),
  );
});
