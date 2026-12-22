import { createContext, useContext, useEffect, useState } from 'react';
import { prefsApi } from './api.js';
import { loadPrefs, saveCopy } from './offline.js';
import { useAuth } from './AuthContext.jsx';
import { takePrefetch } from './useQuery.js';
import { setSoundEnabled } from './sound.js';
import { applyGlow } from './glow.js';
import { applyGlass } from './theme.js';

// Kullanici tercihleri (Bugun'u duzenle, moduller, bildirimler). Tum ekranlar buradan okur.
const PrefsContext = createContext(null);

export function PrefsProvider({ children }) {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState(null);

  useEffect(() => {
    if (!user) return setPrefs(null);
    // Acilista erkenden baslatilan istek varsa o kullanilir (main.jsx)
    (takePrefetch('prefs', loadPrefs) ?? loadPrefs)().then(setPrefs).catch(() => setPrefs({}));
  }, [user]);
  useEffect(() => setSoundEnabled(prefs?.sounds !== false), [prefs]);
  // Arka plan paleti: hesaptaki secim gelince (ve her degisince) uygulanir, cihaza da yazilir
  useEffect(() => {
    if (prefs && 'glowPalette' in prefs) applyGlow(prefs);
    if (prefs && 'glass' in prefs) applyGlass(prefs.glass);
  }, [prefs]);

  // Iyimser guncelleme; sunucu reddederse sunucudaki hale doner
  // strict: hata cagirana firlatilir (formun icinde gostermek icin, UI-07); yoksa sessizce sunucudaki hale donulur
  const update = async (patch, { strict = false } = {}) => {
    setPrefs((p) => ({ ...p, ...patch }));
    try {
      const next = await prefsApi.update(patch);
      setPrefs(next);
      saveCopy('prefs', next);
    } catch (e) {
      prefsApi.get().then(setPrefs).catch((err) => console.error('Tercihler yenilenemedi:', err.message)); // ekranda gosterilecek yer yok; secim sonraki yuklemede duzelir
      if (strict) throw e;
    }
  };

  return <PrefsContext.Provider value={{ prefs: prefs ?? {}, loaded: Boolean(prefs), update }}>{children}</PrefsContext.Provider>;
}

export const usePrefs = () => useContext(PrefsContext);

// Modul acik mi? Tercih yuklenmeden once varsayilan acik kabul edilir.
export const useModule = (key) => usePrefs().prefs[key] !== false;
