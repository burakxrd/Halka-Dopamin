import { useCallback, useEffect, useRef, useState } from 'react';

// Bellekteki son cevaplar. Sayfa tekrar acilinca once bunlar gosterilir, sonra sessizce yenilenir
// (stale-while-revalidate). Oturum degisince temizlenir (AuthContext).
const cache = new Map();
const inflight = new Map(); // ayni anahtar icin yolda olan istek paylasilir
const early = new Map(); // acilis animasyonu sirasinda erkenden baslatilan istekler: { promise, at }
const EARLY_TTL = 15_000; // bundan eski erken cevap kullanilmaz, ekran kendisi yeniden ister

export const clearQueryCache = () => {
  cache.clear();
  inflight.clear();
  early.clear();
};

// Ekran acilmadan once istegi baslatir (or. animasyon oynarken). Ekran acilinca takePrefetch ile ayni
// istegi devralir, ikinci kez gondermez. Hata burada yutulur: devralan ekran hatada istegi kendisi yineler.
export const prefetch = (key, fetcher) => {
  const promise = fetcher();
  promise.catch(() => {});
  early.set(key, { promise, at: Date.now() });
};

// Erken baslatilmis istegi bir kez verir; yoksa ya da eskidiyse null. Hata verdiyse fallback'e duser.
export const takePrefetch = (key, fallback) => {
  const e = early.get(key);
  early.delete(key);
  if (!e || Date.now() - e.at > EARLY_TTL) return null;
  return () => e.promise.catch(fallback);
};

const fetchOnce = (key, fetcher) => {
  if (!inflight.has(key)) inflight.set(key, fetcher().finally(() => inflight.delete(key)));
  return inflight.get(key);
};

export function useQuery(key, fetcher) {
  const [data, setData] = useState(() => cache.get(key) ?? null);
  const [error, setError] = useState('');
  const keyRef = useRef(key);
  keyRef.current = key;
  // fetcher her render'da yeni olabilir; ref'te tutulur ki run yalnizca anahtar degisince
  // yeniden kurulsun ama her cagrida en guncel fetcher kullanilsin.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const version = useRef(0); // her iyimser guncellemede artar

  // shared: sayfa acilisinda yolda olan ayni istek paylasilir; elle yenilemede her zaman yeni istek gider
  const run = useCallback((shared, override) => {
    const started = version.current;
    const fetcher = override ?? fetcherRef.current;
    (shared ? fetchOnce(key, fetcher) : fetcher())
      .then((d) => {
        // Istek yoldayken ekran degistiyse (iyimser guncelleme) eski cevap ustune yazmaz
        if (version.current !== started) return;
        cache.set(key, d);
        if (keyRef.current === key) {
          setData(d);
          setError('');
        }
      })
      .catch((e) => keyRef.current === key && setError(e.message));
  }, [key]);
  const reload = useCallback(() => run(false), [run]);

  useEffect(() => {
    setData(cache.get(key) ?? null);
    run(true, takePrefetch(key, () => fetcherRef.current()));
  }, [key, run]);

  // Iyimser guncellemeler onbellege de yazilir, sayfa donunce kaybolmaz
  const mutate = useCallback(
    (update) => {
      version.current++;
      setData((d) => {
        const next = typeof update === 'function' ? update(d) : update;
        cache.set(key, next);
        return next;
      });
    },
    [key],
  );

  return { data, error, reload, mutate };
}
