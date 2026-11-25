import { useState } from 'react';

// Form gonderimleri icin: yukleniyor + hata durumu
export function useAction(fn) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (...args) => {
    setBusy(true);
    setError('');
    try {
      return await fn(...args);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return { run, busy, error };
}
