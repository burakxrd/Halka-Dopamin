import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { dayApi, focusTestApi, habitApi } from '../../core/api.js';
import { useQuery } from '../../core/useQuery.js';
import { play } from '../../core/sound.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { useAuth } from '../../core/AuthContext.jsx';
import { Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ICONS, dayTitle, isCounter, isShield, isSuccess, stepOf, todaySubtitle, unitOf } from '../habits/habitMeta.js';
import { PROGRAM_DAYS, programState } from '../calm/programData.js';
import PageHeader from './PageHeader.jsx';
import { AddSheet, EditControls, TodayGrid, WIDGETS, widgetOn } from './todayLayout.jsx';
import { ReminderBlock } from '../reminder/Reminder.jsx';

const R = 80;
const CIRC = 2 * Math.PI * R; // 502.7
const STREAK_SEEN = 'halka.streakSeen';

// ---- Gunun halkasi ----
// Pano icin kucuk boy: viewBox ayni, yalnizca cizim boyutu kuculur
const RING_SIZE = 116;
function DayRing({ done, total }) {
  const frac = total ? done / total : 0;
  const pct = Math.round(frac * 100);
  const a = frac * 2 * Math.PI;
  return (
    <Link to="/gelisim" className={`ring small ${pct === 100 ? 'glow' : ''}`} aria-label={`Halka yüzde ${pct}: ${total} alışkanlıktan ${done} tamam. Gelişimi aç.`}>
      <svg width={RING_SIZE} height={RING_SIZE} viewBox="0 0 196 196" aria-hidden="true">
        <defs>
          <linearGradient id="hg" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b46ef0" />
            <stop offset=".45" stopColor="#ff5f8f" />
            <stop offset="1" stopColor="#8b7cf6" />
          </linearGradient>
        </defs>
        <circle cx="98" cy="98" r={R} fill="none" stroke="var(--track)" strokeWidth="20" />
        <circle
          cx="98"
          cy="98"
          r={R}
          fill="none"
          stroke="url(#hg)"
          strokeWidth="20"
          strokeLinecap="round"
          transform="rotate(-90 98 98)"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - frac)}
          style={{ transition: 'stroke-dashoffset .7s cubic-bezier(.3,.7,.3,1)' }}
        />
        <circle cx="98" cy="98" r="62" fill="var(--focus-inner)" stroke="var(--edge)" />
        <circle className="ring-knob" cx={98 + R * Math.sin(a)} cy={98 - R * Math.cos(a)} r="9" fill="#fff" stroke="rgba(0,0,0,.12)" />
      </svg>
      <span className="ring-label">
        <b>%{pct}</b>
        <span className="small">
          {done} / {total} tamam
        </span>
        {total > 0 && <span className="status-dot">{done === total ? 'Gün tamam' : `${total - done} kaldı`}</span>}
      </span>
    </Link>
  );
}

// Sayacli aliskanliklarin "+" dugmesindeki kucuk ilerleme halkasi
function CounterRing({ frac }) {
  const c = 2 * Math.PI * 14.5;
  return (
    <span style={{ position: 'relative', width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width="34" height="34" viewBox="0 0 34 34" style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
        <circle cx="17" cy="17" r="14.5" fill="none" stroke="var(--track)" strokeWidth="3" />
        <circle
          cx="17"
          cy="17"
          r="14.5"
          fill="none"
          stroke="var(--c)"
          strokeWidth="3"
          strokeLinecap="round"
          transform="rotate(-90 17 17)"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset .4s' }}
        />
      </svg>
      <Sf name="plus" size={16} stroke={2.4} />
    </span>
  );
}

// ---- Aliskanlik satiri ----
function HabitRow({ h, menuOpen, onMenu, onTap, onFull, onMini, onReset, onArchive, chainTo }) {
  const done = isSuccess(h.log);
  const counter = isCounter(h);
  const frac = done ? 1 : counter ? Math.min(1, (h.log?.value ?? 0) / h.target) : 0;
  // Sayili aliskanlik hedefe ulasinca da "+" ile saymaya devam eder
  const tapLabel = counter
    ? `+${stepOf(h)} ${unitOf(h)}`
    : done
      ? `${h.name} geri al`
      : isShield(h)
        ? 'Bugün başardım'
        : `${h.name} tamamla`;

  return (
    <>
      <div className={`habit-row ${done ? 'done' : ''}`} style={{ '--c': h.color, zIndex: menuOpen ? 20 : 'auto' }}>
        <span className="fill" style={{ width: `${frac * 100}%` }} />
        <span className="ic">
          <Sf name={ICONS[h.icon]} size={20} />
        </span>
        <button className="txt" onClick={onMenu} aria-label={`${h.name} seçenekleri`}>
          <b>{h.name}</b>
          <span>{todaySubtitle(h, h.log)}</span>
        </button>
        <button className="tap" onClick={onTap} aria-label={tapLabel}>
          {counter ? (
            <CounterRing frac={frac} />
          ) : done ? (
            <span className="tick">
              <Sf name="checkmark" size={18} stroke={2.6} />
            </span>
          ) : isShield(h) ? (
            <span className="shield">Başardım</span>
          ) : (
            <span className="empty-circle" />
          )}
        </button>
        {menuOpen && (
          <>
            <button className="click-away" aria-label="Menüyü kapat" onClick={onMenu} />
            <div className="row-menu" role="menu">
              <button role="menuitem" className="strong" onClick={onFull}>
                Yaptım
              </button>
              {h.kind === 'build' && (
                <button role="menuitem" onClick={onMini}>
                  Kolay Halini Yaptım
                </button>
              )}
              {counter && (h.log?.value > 0 || done) && (
                <button role="menuitem" onClick={onReset}>
                  Sıfırla
                </button>
              )}
              <Link role="menuitem" to={`/aliskanlik/${h.id}/duzenle`}>
                Düzenle
              </Link>
              <button role="menuitem" className="danger" onClick={onArchive}>
                Arşivle
              </button>
            </div>
          </>
        )}
      </div>
      {chainTo && <div className="chain-link" aria-hidden="true" style={{ background: `linear-gradient(180deg, ${h.color}, ${chainTo})` }} />}
    </>
  );
}

// ---- Haftalik odak testi (yalnizca pazar) ----
const isSunday = (day) => new Date(day + 'T12:00:00Z').getUTCDay() === 0;

function FocusTestCard() {
  const { data: st } = useQuery('focusTest', focusTestApi.status);
  if (!st?.available) return null;
  const done = st.done;
  const prev = st.previous ?? st.baseline;
  const than = st.previous ? 'geçen haftadan' : 'başlangıçtan';
  const diff = done && prev ? done.score - prev.score : null;
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span className="badge" style={{ background: '#5ac8fa' }}>
          <Sf name="target" size={20} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 19, fontWeight: 600 }}>Haftalık odak testi</span>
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
        <Link to="/odak-testi" className="btn btn-primary" style={{ height: 48, borderRadius: 24, fontSize: 17 }}>
          Odak Testine Başla
        </Link>
      )}
    </div>
  );
}

// ---- Pencereler ----
const MOODS = [
  { id: 'hard', label: 'Zor', color: '#ff453a', text: 'Bugün zor geçti' },
  { id: 'flat', label: 'Orta', color: '#8e8e93', text: 'Bugün normal geçti' },
  { id: 'good', label: 'İyi', color: '#30d158', text: 'Bugün iyi geçti' },
  { id: 'great', label: 'Harika', color: '#0A84FF', text: 'Bugün harika geçti' },
];

// Gun icinde istedigi kadar degistirilebilir; her kayit oncekinin yerine gecer
function CloseDaySheet({ day, initial, onClose, onSaved }) {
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
    <Sheet title="Günü Değerlendir" onClose={onClose}>
      <div className="sub" style={{ fontSize: 16 }}>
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
      <label htmlFor="niyet" className="sub" style={{ fontSize: 16 }}>
        Yarın yapmak istediğin en önemli şey
      </label>
      <input id="niyet" className="input-plain" maxLength={100} placeholder="Örn. 10 sayfa kitap okumak" value={intention} onChange={(e) => setIntention(e.target.value)} />
      {error && (
        <div role="alert" style={{ color: 'var(--red)', fontSize: 15 }}>
          {error}
        </div>
      )}
      <button className="btn btn-primary" style={{ height: 56, borderRadius: 28 }} disabled={busy} onClick={submit}>
        Kaydet
      </button>
    </Sheet>
  );
}

function WeekSheet({ onClose, onEdit }) {
  const [days, setDays] = useState(null);
  useEffect(() => {
    dayApi.week().then(setDays).catch(() => setDays([]));
  }, []);
  const label = (d, i) => (i === 0 ? 'Bugün' : i === 1 ? `Dün · ${new Date(d + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'long' })}` : new Date(d + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'long' }));
  return (
    <Sheet title="Bu hafta" onClose={onClose}>
      <div className="sub">Unuttuğun bir günü 2 gün içinde düzeltebilirsin.</div>
      <div>
        {(days ?? []).map((d, i) => (
          <div key={d.day} className="week-row">
            <span>{label(d.day, i)}</span>
            <b>{d.total ? `%${Math.round((d.done / d.total) * 100)}` : '—'}</b>
            {d.editable && (
              <button className="nav-btn" style={{ fontSize: 15 }} onClick={() => onEdit(d.day)}>
                Düzenle
              </button>
            )}
          </div>
        ))}
      </div>
    </Sheet>
  );
}

function CategorySheet({ existing, onClose, onCreated }) {
  const [name, setName] = useState('');
  const suggestions = ['Spor', 'Aile', 'İş', 'Finans', 'Ev', 'Maneviyat', 'Yaratıcılık'].filter((s) => !existing.includes(s));
  const add = async () => {
    const value = name.trim();
    if (!value) return onClose();
    try {
      onCreated(await habitApi.createCategory(value));
    } catch {
      onClose();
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
      <button className="btn btn-primary" style={{ height: 54, borderRadius: 27 }} onClick={add}>
        Kategoriyi Ekle
      </button>
    </Sheet>
  );
}

// ---- Ekran ----
export default function TodayPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const pastDay = params.get('gun');
  // Son gorulen veri hemen gosterilir, arka planda yenilenir
  const { data, error, reload: load, mutate: setData } = useQuery(`today:${pastDay ?? ''}`, () => habitApi.today(pastDay));
  // Uygulama gece arka planda kalip sabah acilinca dunku liste kalmasin (isaretlemeler dune yazilirdi).
  // Gunu sunucu soyler: one gelince ve acik kaldikca 15 dakikada bir yenilenir.
  // Maliyet: /habits/today, ekran acikken en fazla saatte 4 kez.
  useEffect(() => {
    if (pastDay) return;
    const refresh = () => document.visibilityState === 'visible' && load();
    const id = setInterval(refresh, 15 * 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [pastDay, load]);
  const [menu, setMenu] = useState(null);
  const [closed, setClosed] = useState({});
  const [sheet, setSheet] = useState(null); // 'close' | 'week' | 'category' | 'add'
  const [editing, setEditing] = useState(false); // Bugun'u duzenle: bloklari sirala, kaldir
  useEffect(() => {
    if (!editing) return;
    const onKey = (e) => e.key === 'Escape' && setEditing(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);
  const [toast, toastView] = useToast();
  const { prefs: p, loaded: prefsLoaded, update: updatePrefs } = usePrefs();
  const { user } = useAuth();
  const news = useOutletContext(); // arkadaslardan gelenler (TabsLayout)
  // "Bugun'u duzenle" ayari ve modul birlikte acik olmali
  const prefs = {
    ...p,
    showCraving: p.showCraving !== false && p.modCraving !== false,
    showEvening: p.showEvening !== false && p.modEvening !== false,
    showCompleted: p.showCompleted !== false,
    categories: p.modCategories !== false,
  };

  // Yeni kullanici: ilk acilis akisina yonlendir (alışkanligi yoksa ve henuz gecmediyse)
  useEffect(() => {
    if (prefsLoaded && !p.onboarded && data && !data.habits.length && data.day === data.today) navigate('/baslangic', { replace: true });
  }, [prefsLoaded, p.onboarded, data, navigate]);

  // Dun halka bos kaldiysa (gunde bir kez) "seri bitti" ekranini goster
  useEffect(() => {
    if (pastDay) return;
    const today = new Date().toLocaleDateString('en-CA');
    if (localStorage.getItem(STREAK_SEEN) === today) return;
    dayApi
      .streak()
      .then((s) => {
        localStorage.setItem(STREAK_SEEN, today);
        if (s.broken) navigate('/seri');
      })
      .catch(() => {});
  }, [pastDay, navigate]);

  const patchHabit = (id, log) => setData((d) => ({ ...d, habits: d.habits.map((h) => (h.id === id ? { ...h, log } : h)) }));

  // Ayni aliskanligin kayitlari sirayla gider (hizli dokunuslarda son yazilan kazanir, sira karismaz)
  const queues = useRef(new Map());
  const latest = useRef(new Map());
  const sendLog = (id, body) => {
    const p = (queues.current.get(id) ?? Promise.resolve()).catch(() => {}).then(() => habitApi.setLog(id, body));
    queues.current.set(id, p);
    return p;
  };

  // Iyimser guncelleme: ekran hemen degisir, sunucu hata verirse geri alinir
  const saveLog = async (h, next, message) => {
    const prev = h.log;
    const n = (latest.current.get(h.id) ?? 0) + 1;
    latest.current.set(h.id, n);
    const isLatest = () => latest.current.get(h.id) === n;
    setMenu(null);
    patchHabit(h.id, { ...next, updatedAt: new Date().toISOString() });
    // Ses dokunur dokunmaz calar; sunucuyu beklemez
    // Zaten tamamlanmis sayaca eklemek tamamlanma sesini tekrar caldirmaz
    const completes = isSuccess(next) && !isSuccess(prev);
    const ringFull = completes && data.habits.every((x) => x.id === h.id || isSuccess(x.log));
    play(ringFull ? 'ringFull' : completes ? 'done' : isSuccess(prev) || (next.value ?? 0) < (prev?.value ?? 0) ? 'undo' : 'tap');
    try {
      const saved = await sendLog(h.id, { day: data.day, ...next });
      if (!isLatest()) return; // arkadan yeni dokunus geldi; ekrani o belirler
      patchHabit(h.id, saved);
      const undo = async () => {
        latest.current.set(h.id, n + 1);
        play('undo');
        patchHabit(h.id, prev);
        await sendLog(h.id, { day: data.day, value: prev?.value ?? 0, status: prev?.status ?? null }).catch(load);
      };
      toast(message, undo);
      const willComplete = data.habits.every((x) => (x.id === h.id ? isSuccess(next) : isSuccess(x.log)));
      if (willComplete && completes) navigator.vibrate?.(30); // halka doldu: tek titresim
    } catch (e) {
      if (!isLatest()) return;
      patchHabit(h.id, prev);
      toast(e.message);
    }
  };

  const onTap = (h) => {
    const value = h.log?.value ?? 0;
    // Sayili aliskanlik: her dokunus ekler; hedef dolunca "tamamlandi" olur ama sayim surer
    if (isCounter(h)) {
      const n = +(value + stepOf(h)).toFixed(1);
      const wasDone = isSuccess(h.log);
      const full = n >= h.target;
      const status = full ? 'done' : h.log?.status === 'mini' ? 'mini' : null;
      const msg = full && !wasDone ? `${h.name} tamamlandı · ${n} / ${h.target}` : `+${stepOf(h)} ${unitOf(h)} · ${n} / ${h.target}`;
      return saveLog(h, { value: n, status }, msg);
    }
    if (isSuccess(h.log)) return saveLog(h, { value: 0, status: null }, `${h.name} geri alındı`);
    if (isShield(h)) return saveLog(h, { value, status: 'done' }, 'Bugün başardın');
    saveLog(h, { value, status: 'done' }, `${h.name} tamamlandı`);
  };

  // Dunku soz: iyimser isaretleme, hata olursa geri alinir
  const togglePromise = async () => {
    const next = !data.promise.done;
    const setDone = (done) => setData((d) => ({ ...d, promise: d.promise && { ...d.promise, done } }));
    setDone(next);
    play(next ? 'done' : 'undo');
    try {
      await dayApi.setPromise(data.day, next);
      if (next) toast('Sözünü tuttun');
    } catch (e) {
      setDone(!next);
      toast(e.message);
    }
  };

  const archive = async (h) => {
    setMenu(null);
    try {
      await habitApi.archive(h.id);
      setData((d) => ({ ...d, habits: d.habits.filter((x) => x.id !== h.id) }));
      toast(`${h.name} arşivlendi`, async () => {
        await habitApi.restore(h.id);
        load();
      });
    } catch (e) {
      toast(e.message);
    }
  };

  if (!data) {
    return (
      <Screen className="with-tabs">
        <PageHeader title="Bugün" />
        {!error && <Skeleton height={250} />}
        {!error && <Skeleton height={72} count={3} />}
        {error && (
          <div className="card empty">
            <div className="sub">{error}</div>
            <button className="nav-btn" onClick={load}>
              Tekrar Dene
            </button>
          </div>
        )}
      </Screen>
    );
  }

  const { habits, categories } = data;
  const done = habits.filter((h) => isSuccess(h.log)).length;
  const isToday = data.day === data.today;
  const dayMood = MOODS.find((m) => m.id === data.dayNote?.mood);

  // Kategorilere gore grupla; kategorisiz olanlar "Diger" altinda. Kategoriler modulu kapaliysa tek liste.
  const groupDefs = prefs.categories ? [...categories, { id: null, name: 'Diğer' }] : [{ id: 'all', name: null }];
  const groups = groupDefs
    .map((c) => {
      const list = c.id === 'all' ? habits : habits.filter((h) => (h.categoryId ?? null) === c.id);
      const chain = list.some((h) => h.anchor);
      const visible = (chain ? list : [...list.filter((h) => !isSuccess(h.log)), ...list.filter((h) => isSuccess(h.log))]).filter(
        (h) => prefs.showCompleted || !isSuccess(h.log),
      );
      return { ...c, list, visible, chain, doneCount: list.filter((h) => isSuccess(h.log)).length };
    })
    .filter((g) => g.list.length); // bos kategoriler aliskanlik formunda secilir

  // Kullanici duzeni: null ise hic duzenlenmemis (eski hesaplar) ve klasik gorunum korunur
  const custom = Array.isArray(p.todayLayout);
  const classic = ['ring', ...(prefs.showEvening ? ['evening'] : []), 'reminder', 'habits'];
  const layout = (custom ? p.todayLayout : classic).filter((id) => widgetOn(p, id));
  // Modulu kapali bloklar duzende saklanir; modul acilinca yerlerine donerler
  const hidden = custom ? p.todayLayout.filter((id) => !widgetOn(p, id)) : [];
  // Duzenleme listesi: klasik gorunumdeki Canim cekiyor dugmesi de bir blok olur
  const editItems = custom ? layout : [...layout, ...(prefs.showCraving ? ['craving'] : [])];
  const saveLayout = (next) => updatePrefs({ todayLayout: [...next, ...hidden] });
  const addWidget = (id) => {
    setSheet(null);
    saveLayout([...editItems, id]);
    play('tap');
    toast(`${WIDGETS[id].title} eklendi`);
  };
  const canAdd = Object.keys(WIDGETS).some((id) => widgetOn(p, id) && !editItems.includes(id));
  const program = programState(p);
  const chevron = (
    <span style={{ color: 'var(--sub2)', display: 'flex' }}>
      <Sf name="chevron.right" size={16} stroke={2.2} />
    </span>
  );
  // Kisayol blogu: yarim genislikte kutucuk, tek basina kalinca satir
  const shortcut = (id, to, text) => (wide) =>
    wide ? (
      <Link to={to} className="row-card">
        <span className="badge" style={{ background: WIDGETS[id].color }}>
          <Sf name={WIDGETS[id].icon} size={20} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 19, fontWeight: 600 }}>{WIDGETS[id].title}</span>
          <span className="sub" style={{ display: 'block' }}>
            {text}
          </span>
        </span>
        {chevron}
      </Link>
    ) : (
      <Link to={to} className="card tile today-tile">
        <span className="badge" style={{ background: WIDGETS[id].color }}>
          <Sf name={WIDGETS[id].icon} size={20} />
        </span>
        <span style={{ minWidth: 0 }}>
          <span className="tile-title">{WIDGETS[id].title}</span>
          <span className="sub clamp-2">{text}</span>
        </span>
      </Link>
    );

  // Bloklar: tam genislikte mi cizildigini alanlar fonksiyon
  const blocks = {
    ring: (wide) => (
      <div className={`card ring-card ${wide ? 'wide' : ''}`}>
        <DayRing done={done} total={habits.length} />
        <div className="ring-links">
          <Link to="/gelisim" style={{ color: 'var(--acc)' }}>
            <Sf name="flame" size={18} stroke={2.2} />
            {data.streak} gün seri
          </Link>
        </div>
      </div>
    ),

    reminder: <ReminderBlock toast={toast} />,
    craving: shortcut('craving', '/canim-cekiyor', 'Aklın telefona kaydıysa · 90 saniye nefes'),
    focus: shortcut('focus', '/sakinles/odak', 'Süre tut ve çalış'),
    program: shortcut(
      'program',
      '/program',
      program.finished
        ? '21 günü tamamladın'
        : program.paused
          ? 'Ara verildi'
          : program.doneToday
            ? 'Bugünkü görevi yaptın'
            : `Gün ${program.index + 1}: ${PROGRAM_DAYS[program.index][0]}`,
    ),
    friends: shortcut(
      'friends',
      '/arkadaslar',
      news.pokes.length ? `${news.pokes.join(', ')} seni dürttü` : news.turns ? `${news.turns} oyunda sıra sende` : 'Yeni bir şey yok',
    ),

    evening: (
      <>
        {data.promise && (
          <button
            className={`row-card promise-card ${data.promise.done ? 'done' : ''}`}
            aria-pressed={data.promise.done}
            aria-label={`${isToday ? 'Dün' : 'Önceki gün'} kendine söz verdin: ${data.promise.text}. ${data.promise.done ? 'Yapıldı' : 'Yapıldı olarak işaretle'}`}
            onClick={togglePromise}
          >
            <span className="badge" style={{ background: data.promise.done ? 'var(--green)' : '#ff9f0a' }}>
              <Sf name="target" size={20} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="sub" style={{ display: 'block', fontSize: 14 }}>
                {isToday ? 'Dün' : 'Önceki gün'} kendine söz verdin
              </span>
              <span style={{ display: 'block', fontSize: 17, fontWeight: 600, textDecoration: data.promise.done ? 'line-through' : 'none' }}>{data.promise.text}</span>
            </span>
            {data.promise.done ? (
              <span className="tick" style={{ background: 'var(--green)' }}>
                <Sf name="checkmark" size={18} stroke={2.6} />
              </span>
            ) : (
              <span className="empty-circle" />
            )}
          </button>
        )}

        {isToday && (
          <button className="row-card" style={{ marginTop: 4 }} onClick={() => setSheet('close')}>
            <span className="badge" style={{ background: '#5e5ce6' }}>
              <Sf name="moon" size={20} />
            </span>
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block', fontSize: 19, fontWeight: 600 }}>Günü değerlendir</span>
              <span className="sub" style={{ display: 'block' }}>
                {dayMood ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text)', fontWeight: 500 }}>
                    <i style={{ width: 10, height: 10, borderRadius: '50%', background: dayMood.color, flexShrink: 0 }} />
                    {dayMood.text}
                  </span>
                ) : data.dayNote ? (
                  'Kaydedildi · Değiştirmek için dokun'
                ) : (
                  'Bugün nasıl geçti? · 1 dakika'
                )}
              </span>
              {data.dayNote?.intention && (
                <span className="small" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Yarın: {data.dayNote.intention}
                </span>
              )}
            </span>
            {chevron}
          </button>
        )}
      </>
    ),

    habits: (
      <>
        <div style={{ display: 'flex', alignItems: 'center', marginTop: 14 }}>
          <h2 className="h2" style={{ margin: 0, flex: 1 }}>
            Alışkanlıklar
          </h2>
          <Link to="/kutuphane" className="link" style={{ fontSize: 18, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4, minHeight: 36 }}>
            <Sf name="plus" size={18} stroke={2.2} />
            Ekle
          </Link>
          <Link to="/aliskanliklar" className="link" style={{ fontSize: 18, fontWeight: 500, marginLeft: 16, minHeight: 36, display: 'flex', alignItems: 'center' }}>
            Tümü
          </Link>
        </div>

        {!habits.length && (
          <div className="card empty" style={{ gap: 8 }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{isToday ? 'Henüz alışkanlık eklemedin' : 'Bu gün için alışkanlık yok'}</div>
            <div className="sub">Örneğin su içmek, kitap okumak ya da yürümek. Eklediğin alışkanlıkları her gün burada işaretlersin.</div>
            <Link to="/aliskanlik/yeni" className="btn btn-primary" style={{ marginTop: 8 }}>
              İlk Alışkanlığını Ekle
            </Link>
            <Link to="/baslangic?bolum=hedef" className="nav-btn" style={{ alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
              Bana Öneri Ver
            </Link>
          </div>
        )}

        {/* Ilk gun ipucu: kolay hali de seriyi korur */}
        {isToday && habits.length > 0 && done === 0 && user.createdAt?.slice(0, 10) === new Date().toISOString().slice(0, 10) && (
          <div className="banner" style={{ alignItems: 'flex-start' }}>
            <Sf name="lightbulb" size={20} stroke={2} style={{ color: '#ff9f0a', flex: 'none' }} />
            <span>
              <b>İpucu:</b> Yapınca sağdaki yuvarlağa dokun. Az vaktin varsa alışkanlığın adına dokunup “Kolay Halini Yaptım” seçeneğini kullan.
            </span>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {groups.map((g) => {
            const key = g.id ?? 'other';
            const open = !closed[key];
            return (
              <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                {g.name && (
                  <button className="group-head" aria-expanded={open} onClick={() => setClosed((c) => ({ ...c, [key]: open }))}>
                    <span className="name">
                      {g.name}
                      {g.chain && <span className="chain-badge">sıralı</span>}
                    </span>
                    <span className="count">{`${g.doneCount}/${g.list.length}`}</span>
                    <span className="chev" style={{ transform: `rotate(${open ? 0 : -90}deg)` }}>
                      <Sf name="chevron.down" size={16} stroke={2.6} />
                    </span>
                  </button>
                )}
                {open && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {g.visible.map((h, i) => (
                      <HabitRow
                        key={h.id}
                        h={h}
                        menuOpen={menu === h.id}
                        onMenu={() => setMenu(menu === h.id ? null : h.id)}
                        onTap={() => onTap(h)}
                        onFull={() => saveLog(h, { value: isCounter(h) ? Math.max(h.target, h.log?.value ?? 0) : h.log?.value ?? 0, status: 'done' }, `${h.name} tamamlandı`)}
                        onReset={() => saveLog(h, { value: 0, status: null }, `${h.name} sıfırlandı`)}
                        onMini={() => saveLog(h, { value: h.log?.value ?? 0, status: 'mini' }, `${h.name}: kolay hali yapıldı`)}
                        onArchive={() => archive(h)}
                        chainTo={g.chain && i < g.visible.length - 1 ? g.visible[i + 1].color : null}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {prefs.categories && (
            <button className="dashed-btn" style={{ marginTop: 6 }} onClick={() => setSheet('category')}>
              + Yeni Kategori
            </button>
          )}
        </div>
      </>
    ),
  };

  return (
    <Screen className="with-tabs">
      <button
        className="text-btn"
        style={{ fontSize: 15, minHeight: 28, alignSelf: 'flex-start', padding: 0, marginBottom: -10 }}
        onClick={() => setSheet('week')}
      >
        {dayTitle(data.day)}
        <Sf name="chevron.down" size={14} stroke={2.6} />
      </button>
      <PageHeader
        title={isToday ? 'Bugün' : 'Geçmiş gün'}
        actions={
          editing ? (
            <button className="pill" style={{ fontWeight: 600 }} onClick={() => setEditing(false)}>
              Bitti
            </button>
          ) : (
            !custom &&
            prefs.showCraving && (
              <Link to="/canim-cekiyor" className="pill">
                <Sf name="water.waves" size={18} stroke={2} />
                Canım Çekiyor
              </Link>
            )
          )
        }
      />

      {!isToday && (
        <div className="banner">
          <span>Bu günü düzenliyorsun.</span>
          <button className="nav-btn" style={{ fontSize: 15, minHeight: 32 }} onClick={() => setParams({})}>
            Bugün’e Dön
          </button>
        </div>
      )}

      {!custom && isToday && news.pokes.length > 0 && (
        <Link to="/arkadaslar" className="banner">
          <span>
            <b>{news.pokes.join(', ')}</b> seni dürttü.
          </span>
          <Sf name="chevron.right" size={16} stroke={2.2} style={{ color: 'var(--sub2)' }} />
        </Link>
      )}

      {/* Haftalik odak testi duzenden bagimsiz: her pazar kendiliginden cikar */}
      {!editing && isToday && isSunday(data.today) && <FocusTestCard />}

      {editing || layout.length ? (
        <>
          <TodayGrid
            items={editing ? editItems : layout}
            editing={editing}
            renderBlock={(id, wide) => (typeof blocks[id] === 'function' ? blocks[id](wide) : blocks[id])}
            onStartEdit={() => setEditing(true)}
            onChange={saveLayout}
          />
          {editing ? (
            <EditControls
              items={editItems}
              canAdd={canAdd}
              showCompleted={prefs.showCompleted}
              onAdd={() => setSheet('add')}
              onShowCompleted={(v) => updatePrefs({ showCompleted: v })}
              onDone={() => setEditing(false)}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
              {custom && canAdd && (
                <button className="dashed-btn" onClick={() => setSheet('add')}>
                  + Ekle
                </button>
              )}
              <button className="nav-btn" style={{ fontSize: 16, fontWeight: 600, alignSelf: 'center' }} onClick={() => setEditing(true)}>
                Bugün’ü Düzenle
              </button>
              <span className="small" style={{ alignSelf: 'center' }}>
                Ya da bir bloğa basılı tut.
              </span>
            </div>
          )}
        </>
      ) : (
        <button className="today-add" onClick={() => setSheet('add')}>
          <Sf name="plus" size={40} stroke={2.2} />
          Ekle
        </button>
      )}

      {toastView}
      {sheet === 'close' && (
        <CloseDaySheet
          day={data.day}
          initial={data.dayNote}
          onClose={() => setSheet(null)}
          onSaved={(note) => {
            const first = !data.dayNote;
            setData((d) => ({ ...d, dayNote: note }));
            setSheet(null);
            // Ilk degerlendirmede kutlama; sonraki degisikliklerde yalnizca kisa bir bildirim
            if (first) navigate(`/kutlama?seri=${data.streak}`);
            else toast('Güncellendi');
          }}
        />
      )}
      {sheet === 'week' && (
        <WeekSheet
          onClose={() => setSheet(null)}
          onEdit={(day) => {
            setSheet(null);
            setParams({ gun: day });
          }}
        />
      )}
      {sheet === 'category' && (
        <CategorySheet
          existing={categories.map((c) => c.name)}
          onClose={() => setSheet(null)}
          onCreated={(c) => navigate(`/aliskanlik/yeni?kategori=${c.id}`)}
        />
      )}
      {sheet === 'add' && <AddSheet items={editItems} prefs={p} onAdd={addWidget} onClose={() => setSheet(null)} />}
    </Screen>
  );
}
