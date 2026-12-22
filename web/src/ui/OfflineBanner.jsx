import { useEffect, useState } from 'react';
import { OFFLINE_EVENT } from '../core/events.js';
import { pendingLogs, setSyncProblem, syncPending, syncProblem } from '../core/offline.js';

const RETRY_MS = 60_000;
const read = () => ({ online: navigator.onLine, waiting: pendingLogs().length, problem: syncProblem() });

// Baglanti koparsa ustte sakin bir uyari. Bekleyen isaretler baglanti gelince, uygulama one gelince ve
// bekleyen oldukca dakikada bir gonderilir (maliyet: bekleyen isaret basina bir kucuk yazma; bekleyen yoksa istek yok).
export default function OfflineBanner({ signedIn }) {
  const [state, setState] = useState(read);
  useEffect(() => {
    const update = () => setState(read());
    const sync = () => {
      update();
      if (signedIn && document.visibilityState === 'visible' && navigator.onLine && pendingLogs().length) syncPending();
    };
    sync();
    const id = setInterval(sync, RETRY_MS);
    window.addEventListener('online', sync);
    window.addEventListener('offline', update);
    window.addEventListener(OFFLINE_EVENT, update);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', update);
      window.removeEventListener(OFFLINE_EVENT, update);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [signedIn]);
  const { online, waiting, problem } = state;
  return (
    <div role="status">
      {!online && (
        <div className="offline">
          <b>Çevrimdışısın.</b>{' '}
          {signedIn && waiting ? `${waiting} işaret telefonunda bekliyor, bağlantı gelince göndereceğiz.` : signedIn ? 'Alışkanlıklarını işaretlemeye devam edebilirsin.' : 'Bağlantı gelince devam edebilirsin.'}
        </div>
      )}
      {online && problem && (
        <div className="offline">
          {problem}
          <button onClick={() => setSyncProblem('')}>Kapat</button>
        </div>
      )}
    </div>
  );
}
