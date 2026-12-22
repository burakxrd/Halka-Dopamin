import { parseNumber } from '../../core/number.js';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dayApi, focusTestApi, habitApi } from '../../core/api.js';
import { useQuery } from '../../core/useQuery.js';
import { Alert, Sheet, Skeleton } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { unitOf } from '../habits/habitMeta.js';

// ---- Haftalik odak testi (yalnizca pazar) ----
// Duzenleme modunda kutuya dokununca: surukle-birakin erisilebilir karsiligi
export function BlockMenuSheet({ title, index, count, size, canResize, onMove, onResize, onRemove, onClose }) {
  return (
    <Sheet title={title} action="Bitti" onClose={onClose}>
      <div className="list-card" style={{ background: 'var(--field)' }}>
        <button className="list-row" disabled={index === 0} onClick={() => onMove(-1)}>
          Yukarı Taşı
        </button>
        <button className="list-row" disabled={index === count - 1} onClick={() => onMove(1)}>
          Aşağı Taşı
        </button>
        {canResize && (
          <button className="list-row" onClick={onResize}>
            {size === 'small' ? 'Genişlet' : 'Daralt'}
          </button>
        )}
        {onRemove && (
          <button className="list-row" style={{ color: 'var(--red-text)' }} onClick={onRemove}>
            Kaldır
          </button>
        )}
      </div>
    </Sheet>
  );
}

// Sayili aliskanliga deger girme (menudeki "Miktarı Gir")
export function ValueSheet({ h, onSave, onClose }) {
  const [text, setText] = useState(String(h.log?.value ?? 0));
  const n = parseNumber(text);
  const valid = text.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100_000;
  return (
    <Sheet title={h.name} action="Vazgeç" onClose={onClose}>
      <div className="sub">
        Bugün ne kadar yaptın? Hedef: {h.target} {unitOf(h)}
      </div>
      <input
        className="input-plain"
        inputMode="decimal"
        aria-label={`${h.name} miktarı`}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && valid && onSave(n)}
      />
      <button className="grad-btn" style={{ justifyContent: 'center' }} disabled={!valid} onClick={() => onSave(n)}>
        Kaydet
      </button>
    </Sheet>
  );
}

export const isSunday = (day) => new Date(day + 'T12:00:00Z').getUTCDay() === 0;

export function FocusTestCard() {
  const { data: st } = useQuery('focusTest', focusTestApi.status);
  if (!st?.available) return null;
  const done = st.done;
  const prev = st.previous ?? st.baseline;
  const than = st.previous ? 'geçen haftadan' : 'başlangıçtan';
  const diff = done && prev ? done.score - prev.score : null;
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <span className="badge badge-mono">
          <Sf name="target" size={20} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 'var(--fs-20)', fontWeight: 600 }}>Haftalık odak testi</span>
          <span className="sub" style={{ display: 'block' }}>
            {done
              ? `Bu haftanın puanı ${done.score}${diff == null ? '' : diff > 0 ? ` · ${than} +${diff}` : diff < 0 ? ` · ${than} −${-diff}` : ` · ${than} değişmedi`}`
              : 'Pazar günleri · 3 dakika'}
          </span>
        </span>
        {done && (
          <span className="tick" style={{ background: 'var(--green)', flexShrink: 0 }}>
            <Sf name="checkmark" size={18} stroke={2.6} />
          </span>
        )}
      </div>
      {!done && (
        <Link to="/odak-testi" className="btn btn-primary" style={{ height: 48, borderRadius: 24, fontSize: 'var(--fs-16)' }}>
          Odak Testine Başla
        </Link>
      )}
    </div>
  );
}

// ---- Pencereler ----
export const MOODS = [
  { id: 'hard', label: 'Zor', color: '#ff453a', text: 'Bugün zor geçti' },
  { id: 'flat', label: 'Orta', color: '#8e8e93', text: 'Bugün normal geçti' },
  { id: 'good', label: 'İyi', color: '#30d158', text: 'Bugün iyi geçti' },
  { id: 'great', label: 'Harika', color: '#0A84FF', text: 'Bugün harika geçti' },
];

// Gun icinde istedigi kadar degistirilebilir; her kayit oncekinin yerine gecer
export function CloseDaySheet({ day, initial, onClose, onSaved }) {
  const [mood, setMood] = useState(initial?.mood ?? null);
  const [intention, setIntention] = useState(initial?.intention ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await dayApi.close({ day, mood, intention });
      const clean = intention.trim();
      onSaved(mood || clean ? { mood, intention: clean || null } : null);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <Sheet title="Günü Değerlendir" action="Vazgeç" onClose={onClose}>
      <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
        Bugün nasıl geçti?
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {MOODS.map((m) => (
          <button key={m.id} className="mood" aria-pressed={mood === m.id} onClick={() => setMood(m.id)}>
            <i style={{ background: m.color }} />
            {m.label}
          </button>
        ))}
      </div>
      <label htmlFor="niyet" className="sub" style={{ fontSize: 'var(--fs-16)' }}>
        Yarın yapmak istediğin en önemli şey
      </label>
      <input id="niyet" className="input-plain" maxLength={100} placeholder="Örn. 10 sayfa kitap okumak" value={intention} onChange={(e) => setIntention(e.target.value)} />
      {error && (
        <div role="alert" style={{ color: 'var(--red-text)', fontSize: 'var(--fs-16)' }}>
          {error}
        </div>
      )}
      <button className="btn btn-primary" style={{ height: 56, borderRadius: 28 }} disabled={busy} onClick={submit}>
        Kaydet
      </button>
    </Sheet>
  );
}

export function WeekSheet({ onClose, onEdit, onSkip, skipLabel }) {
  const [days, setDays] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    dayApi
      .week()
      .then(setDays)
      .catch((e) => setError(e.message));
  }, []);
  const label = (d, i) => (i === 0 ? 'Bugün' : i === 1 ? `Dün · ${new Date(d + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'long' })}` : new Date(d + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'long' }));
  return (
    <Sheet title="Bu hafta" action="Kapat" onClose={onClose}>
      <div className="sub">Unuttuğun bir günü 2 gün içinde düzeltebilirsin.</div>
      <Alert>{error}</Alert>
      {!days && !error && <Skeleton height={44} count={4} />}
      <div>
        {(days ?? []).map((d, i) => (
          <div key={d.day} className="week-row">
            <span>{label(d.day, i)}</span>
            <b>{d.off && !d.done ? 'Atlandı' : d.total ? `%${Math.round((d.done / d.total) * 100)}` : '—'}</b>
            {d.editable && (
              <button className="nav-btn" style={{ fontSize: 'var(--fs-16)' }} onClick={() => onEdit(d.day)}>
                Düzenle
              </button>
            )}
          </div>
        ))}
      </div>
      {onSkip && (
        <button className="btn btn-glass" onClick={onSkip}>
          {skipLabel}
        </button>
      )}
    </Sheet>
  );
}

export function CategorySheet({ existing, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const suggestions = ['Spor', 'Aile', 'İş', 'Finans', 'Ev', 'Maneviyat', 'Yaratıcılık'].filter((s) => !existing.includes(s));
  const add = async () => {
    const value = name.trim();
    if (!value) return onClose();
    setBusy(true);
    setError('');
    try {
      onCreated(await habitApi.createCategory(value));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <Sheet title="Yeni Kategori" action="Vazgeç" onClose={onClose}>
      <div className="sub">Kategoriyi ekledikten sonra içine ilk alışkanlığını eklersin.</div>
      <input className="input-plain" maxLength={30} placeholder="Kategori adı" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="chips">
        {suggestions.map((s) => (
          <button key={s} className="chip" onClick={() => setName(s)}>
            {s}
          </button>
        ))}
      </div>
      <Alert>{error}</Alert>
      <button className="btn btn-primary" style={{ height: 54, borderRadius: 27 }} disabled={busy} onClick={add}>
        Kategoriyi Ekle
      </button>
    </Sheet>
  );
}
