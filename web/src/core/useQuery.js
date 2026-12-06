import { useCallback, useEffect, useRef, useState } from 'react';

// Bellekteki son cevaplar. Sayfa tekrar acilinca once bunlar gosterilir, sonra sessizce yenilenir
// (stale-while-revalidate). Oturum degisince temizlenir (AuthContext).
const cache = new Map();
const inflight = new Map(); // ayni anahtar icin yolda olan istek paylasilir

export const clearQueryCache = () => {
  cache.clear();
  inflight.clear();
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
  const run = useCallback((shared) => {
    const started = version.current;
    const fetcher = fetcherRef.current;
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
    run(true);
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
