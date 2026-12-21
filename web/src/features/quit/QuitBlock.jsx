import { useEffect, useState } from 'react';
import { useAuth } from '../../core/AuthContext.jsx';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { GlassCard } from '../../ui/glass.jsx';
import { Alert, Sheet } from '../../ui/components.jsx';
import DateSelect from '../../ui/DateSelect.jsx';
import TimeSelect from '../../ui/TimeSelect.jsx';
import { parseNumber } from '../../core/number.js';
import { MILESTONES, nextMilestone, quitLevel } from './quitData.js';
import lineUrl from './lung-line.png';
import fillUrl from './lung-fill.png';

// Sigara birakma sayaci. Bilgiler hesapta (tercihlerde: quit) tutulur; her cihazda ayni sayac (UX-305).
// Eski surum cihazda tutuyordu (KEY): ilk acilista hesaba bir kez tasinir, sonra cihazdan silinir.
const KEY = 'halka.quit';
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

// Akciger: cizgi ve ic iki PNG maske; dolgu pembe, --v ile alttan yukari dolar (stiller theme.css'te)
const Lung = ({ value, width }) => (
  <span className="lung" style={{ width, '--v': value, '--lm': `url(${lineUrl})`, '--fm': `url(${fillUrl})` }} role="img" aria-label={`Akciğer yüzde ${Math.round(value * 100)} dolu`}>
    <i className="bg" />
    <i className="fl" />
    <i className="ln" />
  </span>
);

export function QuitBlock({ wide }) {
  const { user } = useAuth();
  const { prefs, loaded, update } = usePrefs();
  const cfg = loaded ? prefs.quit ?? null : null;
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  // Cihazdaki eski kayit: hesapta sayac yoksa tasinir; tasima basarili olunca cihazdan silinir
  const key = `${KEY}.${user.id}`;
  useEffect(() => {
    if (!loaded) return;
    const local = read(key);
    if (!local) return;
    if (prefs.quit) return localStorage.removeItem(key); // hesapta zaten var: hesaptaki gecerli
    update({ quit: { at: local.at, price: local.price, perDay: local.perDay } }, { strict: true })
      .then(() => localStorage.removeItem(key))
      .catch((e) => console.error('Sayac hesaba tasinamadi, sonraki acilista denenir:', e.message)); // cihazdaki kopya durur, veri kaybolmaz
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps -- yalnizca tercihler yuklendiginde bir kez

  // Hata pencerede gosterilsin diye firlatilir
  const save = (v) => update({ quit: v }, { strict: true });

  const ms = cfg ? Math.max(0, now - Date.parse(cfg.at)) : 0;
  const days = ms / DAY_MS;
  const cigs = cfg ? Math.floor(days * cfg.perDay) : 0;
  const saved = (cigs / PACK) * (cfg?.price ?? 0);
  const value = cfg ? quitLevel(days) : 0;
  const next = nextMilestone(days);

  return (
    <>
      <GlassCard
        as="button"
        type="button"
        className={`blk blk-quit ${wide ? '' : 'col'}`}
        onClick={() => loaded && setOpen(true)}
        aria-busy={!loaded}
        aria-label={!loaded ? 'Sigara bırakma sayacı yükleniyor' : cfg ? `Sigarasız ${elapsedText(ms)}. Cebinde kalan ${tl(saved)}. Ayrıntıları aç.` : 'Sigara bırakma sayacını kur'}
      >
        <Lung value={value} width={wide ? 96 : 84} />
        {cfg ? (
          <span className="quit-main">
            <span className="blk-label">Sigarasız · %{Math.round(value * 100)}</span>
            <span className="quit-time">{elapsedText(ms)}</span>
            <span>
              <b className="quit-money">{tl(saved)}</b>
              <span className="blk-sub">cebinde kaldı</span>
            </span>
          </span>
        ) : (
          <span className="quit-main">
            <span className="blk-label">Sigara bırakma sayacı</span>
            <span className="blk-sub">{loaded ? 'Bıraktığın anı seç; vücudundaki değişimi ve biriken parayı gör.' : 'Yükleniyor…'}</span>
          </span>
        )}
      </GlassCard>
      {open && <QuitSheet cfg={cfg} days={days} cigs={cigs} saved={saved} value={value} ms={ms} next={next} onSave={async (v) => { await save(v); setOpen(false); }} onReset={async () => { await save(null); setOpen(false); }} onClose={() => setOpen(false)} />}
    </>
  );
}

function QuitSheet({ cfg, days, cigs, saved, value, ms, next, onSave, onReset, onClose }) {
  const [at, setAt] = useState(toLocalInput(cfg ? new Date(cfg.at) : new Date()));
  const [price, setPrice] = useState(String(cfg?.price ?? 100));
  const [perDay, setPerDay] = useState(String(cfg?.perDay ?? 15));
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Kaydetme ve silme hesaba gider: mesgulken ikinci dokunus yok sayilir, hata pencerede kalir (UI-07)
  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setSaveError('');
    try {
      await fn();
    } catch (e) {
      setSaveError(e.message || 'Kaydedilemedi. Biraz sonra tekrar dene.');
      setBusy(false);
    }
  };
  const atMs = Date.parse(at);
  const p = parseNumber(price); // "1.250,50" gibi Turkce yazim da okunur
  const n = parseNumber(perDay);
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
          <div className="quit-hero">
            <Lung value={value} width={220} />
            <div className="quit-pct">%{Math.round(value * 100)}</div>
            <div className="quit-big">{elapsedText(ms)}</div>
            <div className="sub">sigarasız</div>
          </div>
          <div className="quit-grid">
            <div className="quit-stat">
              <b className="quit-money">{tl(saved)}</b>
              <span className="blk-sub">cebinde kaldı</span>
            </div>
            <div className="quit-stat">
              <b>{cigs.toLocaleString('tr-TR')}</b>
              <span className="blk-sub">içilmeyen sigara</span>
            </div>
            <div className="quit-stat">
              <b>{days >= 1 ? tl(saved / days) : tl(0)}</b>
              <span className="blk-sub">günlük tasarruf</span>
            </div>
            <div className="quit-stat">
              <b>{Math.floor(cigs / PACK).toLocaleString('tr-TR')}</b>
              <span className="blk-sub">paket</span>
            </div>
          </div>
          <div className="quit-sec">Vücudunda neler değişiyor</div>
          <ul className="quit-ms">
            {MILESTONES.map((m) => (
              <li key={m.label} className={days >= m.days ? 'done' : m === next ? 'now' : 'todo'}>
                <span className="ic" aria-hidden="true">{days >= m.days ? '✓' : ''}</span>
                <span>
                  <b>{m.label}</b>
                  <span className="blk-sub">{m.text}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="small">Doluluk kilometre taşlarına göre hesaplanır, tıbbi bir ölçüm değildir. Kaynak: CDC, American Lung Association.</div>
          <div className="quit-sec">Ayarlar</div>
        </>
      )}
      {/* gg.aa.yyyy ve 24 saat: tarayici alani cihaz diline gore aa/gg ve AM/PM gosterebiliyordu (UX-311) */}
      <div className="quit-field">
        <span className="blk-sub">Bıraktığın tarih ve saat</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <DateSelect label="Bıraktığın tarih" min={`${new Date().getFullYear() - 50}-01-01`} yearsAhead={0} value={at.slice(0, 10)} onChange={(d) => setAt(`${d}T${at.slice(11, 16)}`)} />
          <TimeSelect label="Bıraktığın saat" value={at.slice(11, 16)} onChange={(t) => setAt(`${at.slice(0, 10)}T${t}`)} />
        </div>
      </div>
      <label className="quit-field">
        <span className="blk-sub">Paket fiyatı (20'lik, ₺)</span>
        <input className="input-plain" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
      </label>
      <label className="quit-field">
        <span className="blk-sub">Günde kaç sigara içiyordun?</span>
        <input className="input-plain" inputMode="numeric" value={perDay} onChange={(e) => setPerDay(e.target.value)} />
      </label>
      {error && <div className="sub" style={{ color: 'var(--red-text)' }}>{error}</div>}
      <Alert>{saveError}</Alert>
      <button className="grad-btn" style={{ justifyContent: 'center' }} disabled={Boolean(error) || busy} onClick={() => run(() => onSave({ at: new Date(atMs).toISOString(), price: p, perDay: n }))}>
        {busy ? 'Kaydediliyor…' : 'Kaydet'}
      </button>
      {cfg &&
        (confirmReset ? (
          <button className="btn btn-danger" disabled={busy} onClick={() => run(onReset)}>
            Sayacı sil: süre ve birikim hesabından kalkar
          </button>
        ) : (
          <button className="nav-btn" onClick={() => setConfirmReset(true)}>
            Sayacı Sıfırla
          </button>
        ))}
    </Sheet>
  );
}
