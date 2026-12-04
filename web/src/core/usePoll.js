import { useEffect } from 'react';

// fn'i hemen ve sonra her `ms` milisaniyede bir calistirir; uygulama arka plandayken durur. ms yoksa bir kez.
export function usePoll(fn, ms) {
  useEffect(() => {
    fn();
    if (!ms) return;
    const tick = () => document.visibilityState === 'visible' && fn();
    const id = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [fn, ms]);
}
