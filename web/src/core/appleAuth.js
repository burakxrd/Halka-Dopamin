import { authApi } from './api.js';

const SDK_URL = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/tr_TR/appleid.auth.js';
let sdk;

const loadSdk = () =>
  (sdk ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.onload = () => resolve(window.AppleID);
    s.onerror = () => {
      sdk = null;
      reject(new Error('Apple bağlantısı yüklenemedi. İnternetini kontrol et.'));
    };
    document.head.appendChild(s);
  }));

// Apple giris penceresini acar. Kullanici pencereyi kapatirsa null doner.
export async function getAppleCredential() {
  const cfg = await authApi.appleConfig();
  // Sunucuda Apple ayarlari (.env: APPLE_CLIENT_ID) yoksa kullaniciya teknik olmayan bir mesaj goster
  if (!cfg.enabled) throw new Error('Apple ile giriş şu an kullanılamıyor. E-posta ile devam edebilirsin.');

  const AppleID = await loadSdk();
  const nonce = crypto.randomUUID(); // Sunucu, token'daki nonce ile bunu karsilastirir
  AppleID.auth.init({
    clientId: cfg.clientId,
    redirectURI: cfg.redirectUri,
    scope: 'name email',
    usePopup: true,
    nonce,
    state: crypto.randomUUID(),
  });

  try {
    const res = await AppleID.auth.signIn();
    const n = res.user?.name; // Apple adi yalnizca ilk yetkilendirmede gonderir
    return {
      idToken: res.authorization.id_token,
      nonce,
      name: [n?.firstName, n?.lastName].filter(Boolean).join(' '),
    };
  } catch (err) {
    if (err?.error === 'popup_closed_by_user' || err?.error === 'user_cancelled_authorize') return null;
    throw new Error('Apple ile giriş başarısız oldu. Tekrar dene.');
  }
}
