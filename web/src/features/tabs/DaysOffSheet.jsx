import { useState } from 'react';
import { dayApi } from '../../core/api.js';
import { Alert, Sheet } from '../../ui/components.jsx';
import { dayTitle } from '../habits/habitMeta.js';

const LENGTHS = [
  [1, 'Yalnızca bugün'],
  [3, '3 gün'],
  [7, '1 hafta'],
  [14, '2 hafta'],
  [30, '30 gün'], // sunucudaki OFF_MAX_DAYS
];
const plus = (day, n) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// "Bugünü atla" ve tatil modu. Gecmis bir gun aciksa yalnizca o gun atlanir.
export function DaysOffSheet({ day, today, onClose, onSaved }) {
  const [length, setLength] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const past = day !== today;
  const to = plus(day, past ? 0 : length - 1);
  const single = to === day;
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await dayApi.setOff(day, to, true);
      onSaved({ from: day, to });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <Sheet title={past ? 'Bu günü atla' : 'Bugünü atla'} action="Vazgeç" onClose={onClose}>
      <div className="sub">
        Hastaysan, tatildeysen ya da günün uygun değilse atla. Serin bozulmaz, yüzden düşmez. İstersen yine de alışkanlık işaretleyebilirsin.
      </div>
      {!past && (
        <div className="chips" role="radiogroup" aria-label="Ne kadar sürsün?">
          {LENGTHS.map(([n, label]) => (
            <button key={n} type="button" role="radio" className="chip" aria-checked={length === n} onClick={() => setLength(n)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="sub" aria-live="polite">
        {single ? dayTitle(day) : `Son gün: ${dayTitle(to)}. Sonra kendiliğinden biter.`}
      </div>
      <Alert>{error}</Alert>
      <button className="btn btn-primary" disabled={busy} onClick={save}>
        {busy ? 'Kaydediliyor…' : single ? (past ? 'Bu günü atla' : 'Bugünü atla') : 'Tatil modunu aç'}
      </button>
    </Sheet>
  );
}
