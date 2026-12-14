import { createContext, useContext, useEffect, useState } from 'react';
import { SESSION_EXPIRED, authApi, tokenStore } from './api.js';
import { getAppleCredential } from './appleAuth.js';
import { clearQueryCache } from './useQuery.js';
import { detachPush, syncPush } from './push.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!tokenStore.get());

  // Kayitli token varsa oturumu sunucudan dogrula
  useEffect(() => {
    if (!tokenStore.get()) return;
    authApi
      .me()
      .then(({ user }) => setUser(user))
      .catch(() => {}) // 401 ise api.js token'i zaten temizler; ag hatasinda token kalir, sonra tekrar denenir
      .finally(() => setReady(true));
  }, []);

  // Bildirim izni verilmisse bu cihazi oturumdaki hesaba bagla
  const userId = user?.id;
  useEffect(() => {
    if (userId) syncPush().catch(() => {});
  }, [userId]);

  // Herhangi bir istek 401 donerse oturumu kapat
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED, onExpired);
  }, []);

  const start = ({ token, user }) => {
    clearQueryCache(); // onceki hesabin verisi gorunmesin
    tokenStore.set(token);
    setUser(user);
  };

  const value = {
    user,
    ready,
    // Sifre dogruysa ikinci adim bilgisi doner (ekran kod sorar); oturum verify2fa ile acilir
    login: async (body) => {
      const r = await authApi.login(body);
      if (r.twoFactor) return r.twoFactor;
      start(r);
    },
    verify2fa: async (body) => start(await authApi.verify2fa(body)),
    register: async (body) => start(await authApi.register(body)),
    appleSignIn: async () => {
      const credential = await getAppleCredential();
      if (credential) start(await authApi.appleSignIn(credential));
    },
    updateUser: setUser,
    logout: async () => {
      await detachPush().catch(() => {}); // token silinmeden once
      // Sunucuda oturumu kapat: anahtarin kopyasi kalsa bile artik calismaz. Ag yoksa ya da hesap
      // zaten silindiyse hata yok sayilir; cikis yine de bu cihazda tamamlanir.
      await authApi.logout().catch(() => {});
      clearQueryCache();
      tokenStore.clear();
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
