import { Capacitor } from '@capacitor/core';

// Odak suresi bitince yerel bildirim (UI-14, UX-007, UX-501). Yalnizca telefon uygulamasinda:
// sayac uygulama arka plandayken ya da kapaliyken calismaz, bildirimi isletim sistemi zamaninda gosterir.
// Tarayicida yerel bildirim yok; orada uygulama aciksa ses calar.
const ID = 7001; // tek odak seansi; yeni zamanlama eskisinin yerine gecer
export const notifyNative = Capacitor.isNativePlatform();
const plugin = () => import('@capacitor/local-notifications').then((m) => m.LocalNotifications);

// 'granted' | 'denied' | 'prompt' | 'web'
export async function notifyPermission() {
  if (!notifyNative) return 'web';
  const { display } = await (await plugin()).checkPermissions();
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
}

// Kullanici "Odaklanmayi baslat"a basinca, ekrandaki aciklamadan sonra istenir (UI-19)
export async function askNotifyPermission() {
  if (!notifyNative) return 'web';
  const { display } = await (await plugin()).requestPermissions();
  return display === 'granted' ? 'granted' : 'denied';
}

export async function scheduleFocusEnd(endsAt, task) {
  if (!notifyNative) return;
  const ln = await plugin();
  await ln.cancel({ notifications: [{ id: ID }] });
  await ln.schedule({
    notifications: [{ id: ID, title: 'Odak seansın bitti', body: task ? `“${task}” bitti mi? Halka’ya dönüp işaretle.` : 'Halka’ya dönüp seansını işaretle.', schedule: { at: new Date(endsAt), allowWhileIdle: true } }],
  });
}

export async function cancelFocusEnd() {
  if (!notifyNative) return;
  await (await plugin()).cancel({ notifications: [{ id: ID }] });
}
