import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { SESSION_EXPIRED, authApi, tokenStore } from './api.js';
import { clearCopies, readCopy, saveCopy, syncPending } from './offline.js';
import { clearQueryCache } from './useQuery.js';
import { detachPush, syncPush } from './push.js';

const AuthContext = createContext(null);

// Acilista oturum kontrolu en fazla bu kadar bekler; sonra "Tekrar dene" cikar (UI-21)
const SESSION_TIMEOUT_MS = 10_000;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!tokenStore.get());
  // Oturum bilinmiyor (ag hatasi, 5xx ya da zaman asimi): token durur, kullanici girise atilmaz (UI-21)
  const [sessionError, setSessionError] = useState('');
  const [checking, setChecking] = useState(false);

  // Kayitli token varsa oturumu sunucudan dogrula. 401 ise api.js token'i temizler ve giris acilir.
  const check = useCallback(() => {
    if (!tokenStore.get()) return;
    setChecking(true);
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Sunucu yanıt vermedi.')), SESSION_TIMEOUT_MS);
    });
    Promise.race([authApi.me(), timeout])
      .then(({ user }) => {
        setSessionError('');
        setUser(user);
      })
      .catch((e) => {
        setSessionError(tokenStore.get() ? e.message : '');
        // Baglanti yok: telefondaki son bilgiyle acilir, oturum baglanti gelince dogrulanir
        const copy = tokenStore.get() && readCopy('me');
        if (copy) setUser((u) => u ?? copy);
      })
      .finally(() => {
        clearTimeout(timer);
        setChecking(false);
        setReady(true);
      });
  }, []);
  useEffect(check, [check]);

  // Baglanti gelince bilinmeyen oturum kendiliginden yeniden denenir
  useEffect(() => {
    if (!sessionError) return;
    window.addEventListener('online', check);
    return () => window.removeEventListener('online', check);
  }, [sessionError, check]);

  // Baglantisiz acilis icin (offline.js)
  useEffect(() => {
    if (user) saveCopy('me', user);
  }, [user]);

  // Bildirim izni verilmisse bu cihazi oturumdaki hesaba bagla
  const userId = user?.id;
  useEffect(() => {
    if (userId) syncPush().catch(() => {});
  }, [userId]);

  // Herhangi bir istek 401 donerse oturumu kapat
  useEffect(() => {
    const onExpired = () => {
      clearCopies();
      setUser(null);
    };
    window.addEventListener(SESSION_EXPIRED, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED, onExpired);
  }, []);

  const start = ({ token, user }) => {
    clearQueryCache(); // onceki hesabin verisi gorunmesin
    clearCopies();
    tokenStore.set(token);
    setUser(user);
  };

  const value = {
    user,
    ready,
    sessionError,
    checking,
    retrySession: check,
    // Sifre dogruysa ikinci adim bilgisi doner (ekran kod sorar); oturum verify2fa ile acilir
    login: async (body) => {
      const r = await authApi.login(body);
      if (r.twoFactor) return r.twoFactor;
      start(r);
    },
    // Oturum anahtari hemen saklanir, ekran ise donen fonksiyon cagrilinca degisir: kod ekrani once onayi gosterir
    verify2fa: async (body) => {
      const r = await authApi.verify2fa(body);
      clearQueryCache(); // onceki hesabin verisi gorunmesin
      clearCopies();
      tokenStore.set(r.token);
      return () => setUser(r.user);
    },
    // Kayit da oturum vermez: e-postaya kod gider, oturum verify2fa ile acilir
    register: async (body) => {
      const r = await authApi.register(body);
      if (r.twoFactor) return r.twoFactor;
      start(r);
    },
    updateUser: setUser,
    logout: async () => {
      await syncPending().catch(() => {}); // gonderilemeyen isaretler hesaba bagli kalir, yeniden girince gider
      await detachPush().catch(() => {}); // token silinmeden once
      // Sunucuda oturumu kapat: anahtarin kopyasi kalsa bile artik calismaz. Ag yoksa ya da hesap
      // zaten silindiyse hata yok sayilir; cikis yine de bu cihazda tamamlanir.
      await authApi.logout().catch(() => {});
      clearQueryCache();
      clearCopies();
      tokenStore.clear();
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
