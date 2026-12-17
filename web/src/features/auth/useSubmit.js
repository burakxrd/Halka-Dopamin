import { useRef, useState } from 'react';

const BUSY_MS = 700; // halka en az bu kadar doner; cevap aninda gelirse dugme titremesin
const DONE_MS = 650; // tik gorunur, sonra ekran degisir
const pause = (ms) => new Promise((r) => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms));

// Giris ekranlarindaki gonderimler: idle -> busy -> done -> onDone(sonuc). Hatada dugme idle'a doner.
export function useSubmit(fn, onDone) {
  const [state, setState] = useState('idle'); // idle | busy | done
  const [error, setError] = useState('');
  const locked = useRef(false); // dugme disabled olmadigi icin ikinci gonderimi bu keser

  const run = async () => {
    if (locked.current) return;
    locked.current = true;
    setState('busy');
    setError('');
    const [result] = await Promise.allSettled([fn(), pause(BUSY_MS)]);
    if (result.status === 'fulfilled') {
      setState('done');
      await pause(DONE_MS);
      onDone(result.value);
    } else {
      setError(result.reason.message);
    }
    setState('idle');
    locked.current = false;
  };

  return { run, state, error };
}
