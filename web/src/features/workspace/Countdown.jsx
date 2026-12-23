import { useEffect, useState } from 'react';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;

// endsAt: son gunun bittigi an (sunucudan). Kalan sure iki anin farkidir; cihazin gunune ya da saat dilimine bakilmaz.
function useRemaining(endsAt) {
  const end = Date.parse(endsAt);
  const [now, setNow] = useState(Date.now);
  const over = end <= now;
  useEffect(() => {
    if (over) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [over, end]);
  return Math.max(0, end - now);
}

const parts = (ms) => ({ d: Math.floor(ms / DAY), h: Math.floor((ms % DAY) / HOUR), m: Math.floor((ms % HOUR) / MIN), s: Math.floor((ms % MIN) / 1000) });
// En buyuk iki birim: "3 gün 4 sa", "5 sa 12 dk", "12 dk 30 sn"
const short = ({ d, h, m, s }) => (d ? `${d} gün ${h} sa` : h ? `${h} sa ${m} dk` : `${m} dk ${s} sn`);
const tone = (ms) => (ms < DAY ? 'soon' : ms < 3 * DAY ? 'near' : '');

// Kartlarda tek satir
export function CountdownText({ endsAt }) {
  const ms = useRemaining(endsAt);
  return <span className={`countdown-text ${tone(ms)}`}>{ms ? `${short(parts(ms))} kaldı` : 'Süre doldu'}</span>;
}

// Proje sayfasinda gun, saat, dakika ve saniye
export default function Countdown({ endsAt, label }) {
  const ms = useRemaining(endsAt);
  const p = parts(ms);
  return (
    // Saniyede bir degisen sayi ekran okuyucuda surekli okunmasin: rol "timer", ozet aria-label'da
    <div className={`glass countdown ${tone(ms)}`} role="timer" aria-label={ms ? `${label}, ${p.d} gün ${p.h} saat kaldı` : `${label}, süre doldu`}>
      <span className="countdown-label">{label}</span>
      {ms ? (
        <span className="countdown-row" aria-hidden="true">
          {[
            [p.d, 'gün'],
            [p.h, 'saat'],
            [p.m, 'dakika'],
            [p.s, 'saniye'],
          ].map(([n, unit]) => (
            <span key={unit}>
              <b>{unit === 'gün' ? n : String(n).padStart(2, '0')}</b>
              <small>{unit}</small>
            </span>
          ))}
        </span>
      ) : (
        <b className="countdown-over">Süre doldu</b>
      )}
    </div>
  );
}
