import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { Alert, Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { HABIT_LIMIT, LIBRARY, libraryTag } from './habitMeta.js';

const CATEGORIES = Object.keys(LIBRARY);
const norm = (s) => s.toLocaleLowerCase('tr-TR');
// Sunucudaki Habit.nameKey ile ayni: buyuk/kucuk harf ve bosluk farki sayilmaz
const nameKey = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');

// Hazir aliskanliklar: secilenler tek dokunusla Bugun'e eklenir
export default function LibraryPage() {
  const navigate = useNavigate();
  const [cat, setCat] = useState('Tümü');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState({}); // ad -> kategori
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Aktif aliskanliklar: var olanlar "Eklendi" gorunur, kalan yer secim yapilirken bilinir (UI-12, UX-402).
  // null: yukleniyor; alinamazsa secim yine yapilir, sinir ve tekrar kaydederken sunucuda denetlenir
  const [mine, setMine] = useState(null);
  const [mineError, setMineError] = useState('');
  const loadMine = useCallback(() => {
    setMineError('');
    habitApi
      .list()
      .then((d) => setMine(new Set(d.habits.map((h) => nameKey(h.name)))))
      .catch((e) => setMineError(e.message));
  }, []);
  useEffect(loadMine, [loadMine]);

  const count = Object.keys(picked).length;
  const left = mine ? Math.max(0, HABIT_LIMIT - mine.size - count) : null; // secimden sonra kalan yer
  const full = left === 0;
  const toggle = (name, category) =>
    setPicked((p) => {
      const next = { ...p };
      if (next[name]) delete next[name];
      else next[name] = category;
      return next;
    });

  const addAll = async () => {
    setBusy(true);
    setError('');
    const items = Object.entries(picked).map(([name, category]) => {
      const { sub, ...item } = LIBRARY[category].find((x) => x.name === name);
      return { ...item, categoryName: category };
    });
    try {
      await habitApi.createMany(items);
      navigate('/');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const sections = CATEGORIES.filter((c) => cat === 'Tümü' || cat === c)
    .map((c) => ({ name: c, list: LIBRARY[c].filter((x) => !query || norm(x.name + ' ' + x.sub).includes(norm(query))) }))
    .filter((s) => s.list.length);

  return (
    <Screen className="craving" >
      <div className="nav-bar">
        <button className="nav-btn" onClick={() => navigate(-1)}>
          Vazgeç
        </button>
        <b className="nav-title">Alışkanlık Ekle</b>
        <button className="nav-btn" style={{ justifySelf: 'end', fontWeight: 600 }} disabled={busy} onClick={() => (count ? addAll() : navigate(-1))}>
          Bitti
        </button>
      </div>

      <div className="input" style={{ height: 44, borderRadius: 12 }}>
        <Sf name="magnifyingglass" size={17} stroke={2.2} />
        <input aria-label="Alışkanlık ara" placeholder="Alışkanlık ara" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {mine && mine.size >= HABIT_LIMIT && (
        <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>
          En fazla {HABIT_LIMIT} alışkanlık takip edebilirsin ve listen dolu. Yenisini eklemek için{' '}
          <Link to="/aliskanliklar" className="link">
            birini arşivle
          </Link>
          .
        </div>
      )}
      <Link to="/aliskanlik/yeni" className="row-card">
        <span className="badge badge-mono">
          <Sf name="plus" size={20} stroke={2.2} />
        </span>
        <span style={{ flex: 1 }}>
          <b style={{ display: 'block' }}>Kendin oluştur</b>
          <span className="small">Adını, türünü ve günlerini sen belirle</span>
        </span>
        <Sf name="chevron.right" size={16} stroke={2.2} style={{ color: 'var(--sub2)' }} />
      </Link>

      <h2 className="h2">Program</h2>
      <Link to="/program" className="row-card" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
        <span className="eyebrow" style={{ color: 'var(--acc)' }}>
          PROGRAM
        </span>
        <b style={{ fontSize: 'var(--fs-16)' }}>21 günde daha az telefon</b>
        <span className="small">21 gün · her gün küçük bir görev</span>
      </Link>

      <div className="scroll-x">
        {['Tümü', ...CATEGORIES].map((c) => (
          <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>

      {!sections.length && (
        <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>
          Bu aramaya uyan öneri yok. Yukarıdaki “Kendin oluştur” ile ekleyebilirsin.
        </div>
      )}
      {sections.map((s) => (
        <div key={s.name} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '0 4px' }}>
            <b style={{ fontSize: 'var(--fs-20)' }}>{s.name}</b>
            <span className="small">{LIBRARY[s.name].length} öneri</span>
          </div>
          <div className="list-card">
            {s.list.map((h) => {
              const on = Boolean(picked[h.name]);
              const owned = Boolean(mine?.has(nameKey(h.name)));
              return (
                <div key={h.name} className="list-row" style={{ paddingTop: 8, paddingBottom: 8 }}>
                  <span style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: h.color, flex: 'none' }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block' }}>{h.name}</span>
                    <span className="small" style={{ display: 'block' }}>
                      {h.sub}
                    </span>
                  </span>
                  <span className="small" style={{ whiteSpace: 'nowrap' }}>
                    {libraryTag(h)}
                  </span>
                  {owned ? (
                    <span className="small" style={{ whiteSpace: 'nowrap' }}>
                      Listende
                    </span>
                  ) : (
                    <button
                      className="add-btn"
                      aria-pressed={on}
                      aria-label={on ? `${h.name} seçildi, kaldır` : full ? `${h.name} eklenemez, yer kalmadı` : `${h.name} seç`}
                      disabled={!on && full}
                      onClick={() => toggle(h.name, s.name)}
                    >
                      {on ? <Sf name="checkmark" size={16} stroke={2.6} /> : <Sf name="plus" size={16} stroke={2.4} />}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {mineError && (
        <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>
          Listendeki alışkanlıklar alınamadı; eklerken yine denetlenir.{' '}
          <button className="link" onClick={loadMine}>
            Tekrar dene
          </button>
        </div>
      )}
      <Alert>{error}</Alert>
      {count > 0 && (
        <div className="add-bar">
          <span>
            <b>{count} alışkanlık</b> eklenecek
            {left != null && (
              <span className="small" style={{ display: 'block' }}>
                {left ? `${left} yerin daha var` : `Sınıra ulaştın (en fazla ${HABIT_LIMIT})`}
              </span>
            )}
          </span>
          <button className="btn btn-primary" style={{ width: 'auto', height: 44, padding: '0 16px' }} disabled={busy} onClick={addAll}>
            Bugün’e Ekle
          </button>
        </div>
      )}
      <div style={{ height: count ? 70 : 0 }} />
    </Screen>
  );
}
