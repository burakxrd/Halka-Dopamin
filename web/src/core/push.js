import { pushApi } from './api.js';

// Telefona bildirim (Web Push). iPhone'da yalnizca "Ana Ekrana Ekle" ile kurulan uygulamada calisir (iOS 16.4+).
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushPermission = () => (pushSupported() ? Notification.permission : 'unsupported');
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

// Telefonun bildirim izni durumuna gore kisa aciklama
export const PUSH_HINT = {
  unsupported: () =>
    isIos() ? 'iPhone’da bildirim almak için önce Safari > Paylaş > Ana Ekrana Ekle ile uygulamayı kur, sonra oradan aç.' : 'Bu tarayıcı bildirimleri desteklemiyor.',
  denied: () => 'Bildirim izni kapalı. Telefonun Ayarlar > Bildirimler bölümünden Halka’ya izin ver.',
};

export function registerServiceWorker() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}

const toKey = (base64) => {
  const s = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};

// Bu cihazi oturumdaki hesaba bagla. Izin yoksa hicbir sey yapmaz.
export async function syncPush() {
  if (pushPermission() !== 'granted') return false;
  const { publicKey } = await pushApi.key();
  if (!publicKey) return false;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const key = toKey(publicKey);
  // Sunucu anahtari degistiyse eski abonelik gecersizdir
  const current = sub?.options?.applicationServerKey;
  if (current && new Uint8Array(current).join() !== key.join()) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await pushApi.subscribe(sub.toJSON());
  return true;
}

// Kullanici dokunusuyla cagrilmali (iPhone izni ancak boyle sorar)
export async function enablePush() {
  if (!pushSupported()) return 'unsupported';
  const result = await Notification.requestPermission();
  if (result !== 'granted') return result;
  await syncPush();
  return 'granted';
}

// Cikista bu cihaz hesaptan ayrilir: baskasi girerse onceki hesabin bildirimleri gelmez
export async function detachPush() {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await pushApi.unsubscribe(sub.endpoint).catch(() => {});
}
