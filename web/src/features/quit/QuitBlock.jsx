import { useEffect, useState } from 'react';
import { useAuth } from '../../core/AuthContext.jsx';
import { GlassCard } from '../../ui/glass.jsx';
import { Sheet } from '../../ui/components.jsx';
import { MILESTONES, nextMilestone } from './quitData.js';

// Sigara birakma sayaci. Bilgiler cihazda tutulur (kullanici kimligiyle); sunucuya gitmez.
const KEY = 'halka.quit';
const GOAL_DAYS = 365; // akciger cubugu 1 yilda dolar
const TICK_MS = 30_000; // dakika gosterildigi icin 30 sn yeter; istek yok, yalnizca ekran tazelenir
const DAY_MS = 86_400_000;
const PACK = 20;

const read = (key) => {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v && Number.isFinite(Date.parse(v.at)) ? v : null;
  } catch {
    return null; // bozuk kopya: sayac bos gorunur, yeniden kurulur
  }
};

const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const tl = (n) => `${Math.round(n).toLocaleString('tr-TR')} ₺`;

function elapsedText(ms) {
  const m = Math.floor(ms / 60_000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  return d ? `${d} gün ${h} sa ${mm} dk` : h ? `${h} sa ${mm} dk` : `${mm} dk`;
}

const Lung = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M11 3v8.2c-1 .9-2.3 2.3-3.2 4-.8 1.6-1.200 3.100-1 4.300C4.600 19.600 3 18.200 3 15.500 3 11 5.500 6 8 5c1.400-.5 2.200.6 3 .8zM13 3v8.200c1 .9 2.300 2.300 3.200 4 .8 1.600 1.200 3.100 1 4.300 2.200.1 3.800-1.300 3.800-4C21 11 18.500 6 16 5c-1.400-.5-2.200.6-3 .8z" />
  </svg>
);

export function QuitBlock({ wide }) {
  const { user } = useAuth();
  const key = `${KEY}.${user.id}`;
  const [cfg, setCfg] = useState(() => read(key));
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  const save = (v) => {
    if (v) localStorage.setItem(key, JSON.stringify(v));
    else localStorage.removeItem(key);
    setCfg(v);
  };

  const ms = cfg ? Math.max(0, now - Date.parse(cfg.at)) : 0;
  const days = ms / DAY_MS;
  const cigs = cfg ? Math.floor(days * cfg.perDay) : 0;
  const saved = (cigs / PACK) * (cfg?.price ?? 0);
  const value = Math.min(1, days / GOAL_DAYS);
  const next = nextMilestone(days);

  return (
    <>
      <GlassCard
        as="button"
        type="button"
        className={`blk blk-quit ${wide ? 'wide' : ''}`}
        onClick={() => setOpen(true)}
        aria-label={cfg ? `Sigarasız ${elapsedText(ms)}. Cebinde kalan ${tl(saved)}. Ayrıntıları aç.` : 'Sigara bırakma sayacını kur'}
      >
        <span className="quit-head">
          <span className="quit-lung">
            <Lung />
          </span>
          <span className="blk-label">{cfg ? 'Akciğerlerin toparlanıyor' : 'Sigara bırakma sayacı'}</span>
          {cfg && <span className="blk-label strong">{Math.round(value * 100)}%</span>}
        </span>
        <span className="quit-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
          <i style={{ width: `${value * 100}%` }} />
        </span>
        {cfg ? (
          <span className="quit-stats">
            <span>
              <b>{elapsedText(ms)}</b>
              <span className="blk-sub">sigarasız</span>
            </span>
            <span>
              <b className="quit-money">{tl(saved)}</b>
              <span className="blk-sub">cebinde kaldı</span>
            </span>
          </span>
        ) : (
          <span className="blk-sub">Bıraktığın anı seç; vücudundaki değişimi, içilmeyen sigarayı ve biriken parayı gör.</span>
        )}
      </GlassCard>
      {open && <QuitSheet cfg={cfg} days={days} cigs={cigs} next={next} onSave={(v) => { save(v); setOpen(false); }} onReset={() => { save(null); setOpen(false); }} onClose={() => setOpen(false)} />}
    </>
  );
}

function QuitSheet({ cfg, days, cigs, next, onSave, onReset, onClose }) {
  const [at, setAt] = useState(toLocalInput(cfg ? new Date(cfg.at) : new Date()));
  const [price, setPrice] = useState(String(cfg?.price ?? 100));
  const [perDay, setPerDay] = useState(String(cfg?.perDay ?? 15));
  const [confirmReset, setConfirmReset] = useState(false);
  const atMs = Date.parse(at);
  const p = Number(price.replace(',', '.'));
  const n = Number(perDay);
  const error = !Number.isFinite(atMs)
    ? 'Tarih seç.'
    : atMs > Date.now()
      ? 'Bırakma zamanı gelecekte olamaz.'
      : !(p >= 0 && p <= 10_000)
        ? 'Paket fiyatı 0 ile 10.000 ₺ arasında olmalı.'
        : !(Number.isInteger(n) && n >= 1 && n <= 100)
          ? 'Günlük sigara 1 ile 100 arasında olmalı.'
          : null;

  return (
    <Sheet title="Sigarasız sayaç" action="Kapat" onClose={onClose}>
      {cfg && (
        <>
          <div className="sub">{cigs.toLocaleString('tr-TR')} sigara içmedin.</div>
          {next && <div className="sub">Sıradaki: {next.label} · {next.text}</div>}
          <ul className="quit-tl">
            {MILESTONES.map((m) => (
              <li key={m.label} className={days >= m.days ? 'done' : ''}>
                <i aria-hidden="true">{days >= m.days ? '✓' : ''}</i>
                <span>
                  <b>{m.label}</b>
                  <span className="blk-sub">{m.text}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="small">Kaynak: CDC, American Lung Association. Genel bilgidir, tıbbi tavsiye değildir.</div>
        </>
      )}
      <label className="quit-field">
        <span className="blk-sub">Bıraktığın tarih ve saat</span>
        <input className="input-plain" type="datetime-local" max={toLocalInput(new Date())} value={at} onChange={(e) => setAt(e.target.value)} />
      </label>
      <label className="quit-field">
        <span className="blk-sub">Paket fiyatı (20'lik, ₺)</span>
        <input className="input-plain" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
      </label>
      <label className="quit-field">
        <span className="blk-sub">Günde kaç sigara içiyordun?</span>
        <input className="input-plain" inputMode="numeric" value={perDay} onChange={(e) => setPerDay(e.target.value)} />
      </label>
      {error && <div className="sub" style={{ color: 'var(--red-text)' }}>{error}</div>}
      <button className="grad-btn" style={{ justifyContent: 'center' }} disabled={Boolean(error)} onClick={() => onSave({ at: new Date(atMs).toISOString(), price: p, perDay: n })}>
        Kaydet
      </button>
      {cfg &&
        (confirmReset ? (
          <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} onClick={onReset}>
            Sayacı sil: süre ve birikim bu cihazdan kalkar
          </button>
        ) : (
          <button className="nav-btn" onClick={() => setConfirmReset(true)}>
            Sayacı Sıfırla
          </button>
        ))}
    </Sheet>
  );
}
