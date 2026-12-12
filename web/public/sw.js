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
      icon: '/icon-192.png?v=2',
      badge: '/badge-96.png',
      tag: d.tag,
      renotify: Boolean(d.tag),
      // Dürtü: destekleyen tarayicilarda bildirimin uzerinde "Geri dürt" dugmesi
      actions: Array.isArray(d.actions) ? d.actions.slice(0, 2) : [],
      data: { url: d.url || '/', tag: d.tag, from: d.from },
    }),
  );
});

// Bildirime dokununca: acik pencere varsa ona gec, yoksa uygulamayi ac
// Dürtü: "Geri dürt" eylemi uygulamayi ?geri-durt=<kimlik> ile acar, dürtme orada (oturumla) gonderilir;
// bildirime dokunmak ?durtme=goruldu ile acar ve uygulama ici bildirim yeniden cikmaz.
// (Service worker oturum anahtarini goremedigi icin geri dürtme uygulama acilmadan yapilamaz.)
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  let url = d.url || '/';
  if (d.tag === 'poke') {
    const u = new URL(url, self.location.origin);
    if (e.action === 'poke-back' && d.from) u.searchParams.set('geri-durt', d.from);
    else u.searchParams.set('durtme', 'goruldu');
    url = u.pathname + u.search;
  }
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const win = list.find((c) => 'focus' in c);
      if (win) return win.focus().then((w) => w?.navigate?.(url) ?? w);
      return self.clients.openWindow(url);
    }),
  );
});
