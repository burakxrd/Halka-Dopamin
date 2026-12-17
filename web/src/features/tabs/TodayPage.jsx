import { Fragment, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { activityApi, circleApi, classApi, dayApi, focusTestApi, habitApi } from '../../core/api.js';
import { wordsFor } from '../classes/groupTypes.js';
import { ClassTile, FriendTile } from '../friends/GroupTiles.jsx';
import { useQuery } from '../../core/useQuery.js';
import { NEWS_EVENT } from '../../core/events.js';
import { play } from '../../core/sound.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { useAuth } from '../../core/AuthContext.jsx';
import { Alert, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import Tip, { useTips } from '../../ui/Tip.jsx';
import { ICONS, capOf, isCounter, isShield, isSuccess, stepOf, todaySubtitle, unitOf } from '../habits/habitMeta.js';
import { useDragSort } from '../habits/useDragSort.js';
import { moveHabit, useHabitOrder } from '../habits/useHabitOrder.js';
import { PROGRAM_DAYS, programState } from '../calm/programData.js';
import { DayStrip, TodayHead } from './TodayHead.jsx';
import { AddSheet, DEFAULT_LAYOUT, EditControls, GROUPS_SLOT, TodayGrid, WIDGETS, move, resizable, groupIdOf, groupWidget, projectIdOf, projectWidget, sizeOf, toSaved, widgetOf, widgetOn, withGroups } from './todayLayout.jsx';
import {
  HeatmapBlock,
  MyTodosBlock,
  NextBlock,
  ProjectBlock,
  RingBlock,
  ShortcutBlock,
  StreakBlock,
  progressOf,
} from './todayBlocks.jsx';
import { GlassCard, ProgressRing } from '../../ui/glass.jsx';
import { ReminderBlock } from '../reminder/Reminder.jsx';
import { PageErrorBoundary, withReload } from '../../core/chunkReload.jsx';

// Seyrek acilan sayfalar ilk indirmeye girmez, dokununca iner (inerken bir an hicbir sey gorunmez)
const NewsSheet = lazy(withReload(() => import('./NewsSheet.jsx')));
const PaletteSheet = lazy(withReload(() => import('../appearance/PaletteSheet.jsx')));
const LazySheet = ({ children }) => (
  <PageErrorBoundary>
    <Suspense fallback={null}>{children}</Suspense>
  </PageErrorBoundary>
);

const STREAK_SEEN = 'halka.streakSeen';
const LONG_PRESS_MS = 450;
const SWIPE_START = 10; // yatayda bu kadar kayinca kaydirma baslar (once dikey kayarsa sayfa kayar)
const SWIPE_LEFT = 92; // acik kalinca: solda Arsivle
const SWIPE_RIGHT = 164; // acik kalinca: sagda Diger ve Sil
const SWIPE_FULL = 230; // bu kadar kaydirip birakinca kenardaki dugme dogrudan calisir
const SWIPE_GAP = 8; // satir ile dugmeler arasi
const EVENING_HOUR = 20; // "Gunu degerlendir" bu saatten sonra gorunur
const LAYOUT_CACHE = 'halka.todayLayout'; // duzenin cihazdaki kopyasi (kullanici kimligiyle)

// ---- Aliskanlik satiri: ikon kutusu + ad + alt yazi + ilerleme halkasi ----
// Halkaya dokun: adim kadar ilerle; sayili aliskanlik hedefi asinca da saymaya devam eder, digerleri
// tamamsa sifirlanir ("Geri al" ile). Ada dokunmak ya da satira uzun basmak secenekleri acar.
function HabitRow({ h, menuOpen, onMenu, onTap, onLong, onSwiped, onFull, onMini, onValue, onReset, onGrab, onArchive, onDelete, chained }) {
  const done = isSuccess(h.log);
  const counter = isCounter(h);
  const value = progressOf(h);
  const press = useRef({ timer: null, fired: false, at: 0 });
  const tapLabel = counter
    ? `${h.name}, ${h.log?.value ?? 0} / ${h.target}${done ? ', tamamlandı' : ''}, ilerlet`
    : done
      ? `${h.name} tamamlandı, sıfırla`
      : isShield(h)
        ? `${h.name}: bugün başardım`
        : `${h.name} tamamla`;
  const down = (e) => {
    press.current.fired = false;
    press.current.at = e.timeStamp;
    clearTimeout(press.current.timer);
    press.current.timer = setTimeout(() => {
      press.current.fired = true;
      navigator.vibrate?.(15);
      onLong();
    }, LONG_PRESS_MS);
  };
  const up = () => clearTimeout(press.current.timer);
  // Uzun basis zaten islendiyse parmak kalkinca gelen tiklama yok sayilir
  const click = (action) => (e) => {
    if (press.current.fired) press.current.fired = false;
    // Telefon takilip zamanlayici gec kalsa da uzun basis, isaretleme sayilmaz (klavyede detail 0)
    else if (e.detail !== 0 && e.timeStamp - press.current.at >= LONG_PRESS_MS) onLong();
    else action();
  };
  // Saga kaydirinca solda "Arsivle", sola kaydirinca sagda "Diger" ve "Sil" acilir ve acik kalir.
  // Sonuna kadar kaydirip birakinca dis kenardaki dugme calisir (arsivle / silme onayi).
  // Dikey hareket sayfanin kaydirmasidir; yatay baslayan hareket uzun basisi iptal eder.
  const swipe = useRef(null);
  const row = useRef(null);
  const [dx, setDx] = useState(0); // satirin o anki kaymasi: + saga, - sola
  const [swiping, setSwiping] = useState(false);
  const open = dx !== 0 && !swiping;
  const full = Math.abs(dx) >= SWIPE_FULL;
  const swipeDown = (e) => {
    swipe.current = { x: e.clientX, y: e.clientY, base: dx, dx, on: false, off: false };
    if (!dx) return;
    up(); // acik satira dokunmak yalnizca kapatir
    press.current.fired = true;
  };
  const swipeMove = (e) => {
    const s = swipe.current;
    if (!s || s.off) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(my) > SWIPE_START && Math.abs(my) > Math.abs(mx)) s.off = true;
      else if (Math.abs(mx) > SWIPE_START) {
        s.on = true;
        setSwiping(true);
        up(); // uzun basis acilmasin
        press.current.fired = true; // parmak kalkinca gelen tiklama yok sayilir
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
      if (!s.on) return;
    }
    const next = s.base + mx;
    if (Math.abs(next) >= SWIPE_FULL && Math.abs(s.dx) < SWIPE_FULL) navigator.vibrate?.(10);
    s.dx = next;
    setDx(next);
  };
  const swipeEnd = (e) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    setSwiping(false);
    if (!s.on) {
      if (s.base) setDx(0);
      return;
    }
    const width = s.dx > 0 ? SWIPE_LEFT : SWIPE_RIGHT;
    // Acmak icin ucte biri yeter; acikken geri itince ayni pay kadar kapanir
    const opened = Math.abs(s.dx) > (s.base ? width * 0.67 : width * 0.33);
    if (e.type === 'pointercancel' || !opened) return setDx(0);
    onSwiped();
    if (Math.abs(s.dx) < SWIPE_FULL) return setDx(s.dx > 0 ? SWIPE_LEFT : -SWIPE_RIGHT);
    setDx(0);
    if (s.dx > 0) onArchive();
    else onDelete();
  };
  const act = (action) => () => {
    setDx(0);
    action();
  };
  // Baska yere dokununca ya da sayfa kayinca kapanir
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'scroll' || !row.current?.contains(e.target)) setDx(0);
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('scroll', close, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('scroll', close);
    };
  }, [open]);
  const pressProps = {
    onPointerDown: down,
    onPointerUp: up,
    onPointerLeave: up,
    onPointerCancel: up,
    onContextMenu: (e) => e.preventDefault(),
  };

  return (
    <>
      <div ref={row} data-sort={h.id} className={`ghabit-swipe ${swiping ? 'swiping' : ''}`}>
        {dx > 0 && (
          <div className={`ghabit-acts left ${full ? 'full' : ''}`} style={{ width: Math.max(0, dx - SWIPE_GAP) }}>
            <button className="archive" onClick={act(onArchive)} aria-label={`${h.name}: arşivle`}>
              <Sf name="archivebox" size={20} stroke={2} />
              Arşivle
            </button>
          </div>
        )}
        {dx < 0 && (
          <div className={`ghabit-acts right ${full ? 'full' : ''}`} style={{ width: Math.max(0, -dx - SWIPE_GAP) }}>
            <button className="more" onClick={act(onMenu)} aria-label={`${h.name}: diğer seçenekler`} aria-haspopup="dialog">
              <Sf name="ellipsis" size={20} stroke={3.4} />
              Diğer
            </button>
            <button className="del" onClick={act(onDelete)} aria-label={`${h.name}: sil`} aria-haspopup="dialog">
              <Sf name="trash" size={20} stroke={2} />
              Sil
            </button>
          </div>
        )}
      <div
        className={`ghabit ${done ? 'done' : ''}`}
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
        onPointerDown={swipeDown}
        onPointerMove={swipeMove}
        onPointerUp={swipeEnd}
        onPointerCancel={swipeEnd}
      >
        {/* Solundan basili tutup surukleyince siralanir; kalkinca yana kaydirma iptal olur */}
        <span className="ic-box grab" onPointerDown={(e) => onGrab(e, () => { swipe.current = null; setDx(0); })} onContextMenu={(e) => e.preventDefault()}>
          <Sf name={ICONS[h.icon]} size={20} />
        </span>
        <button className="txt" onClick={click(onMenu)} {...pressProps} aria-label={`${h.name} seçenekleri`}>
          <b>{h.name}</b>
          <span>{done && !counter ? 'tamamlandı' : todaySubtitle(h, h.log)}</span>
        </button>
        <button className="tap" onClick={click(onTap)} {...pressProps} aria-label={tapLabel}>
          <ProgressRing value={value} size={40} stroke={5}>
            {done ? <Sf name="checkmark" size={16} stroke={3} className="ring-tick" /> : counter ? <span className="ring-num">{pctLabel(value)}</span> : null}
          </ProgressRing>
        </button>
      </div>
      </div>
      {menuOpen && (
        // Alttan acilan pencere: satirin yanindaki menu alttaki kutularin arkasinda kaliyordu
        <Sheet title={h.name} action="Vazgeç" onClose={onMenu}>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            <button className="list-row" onClick={onFull}>
              <b>Yaptım</b>
            </button>
            {h.kind === 'build' && (
              <button className="list-row" onClick={onMini}>
                Kolay Halini Yaptım
              </button>
            )}
            {counter && (
              <button className="list-row" onClick={onValue}>
                Miktarı Gir
              </button>
            )}
            {(done || (counter && h.log?.value > 0)) && (
              <button className="list-row" onClick={onReset}>
                Sıfırla
              </button>
            )}
            <Link className="list-row" to={`/aliskanlik/${h.id}/duzenle`}>
              Düzenle
            </Link>
            <button className="list-row" style={{ color: 'var(--red)' }} onClick={onArchive}>
              Arşivle
            </button>
            <button className="list-row" style={{ color: 'var(--red)' }} onClick={onDelete}>
              Sil
            </button>
          </div>
        </Sheet>
      )}
      {chained && <div className="chain-link" aria-hidden="true" />}
    </>
  );
}

// ---- Haftalik odak testi (yalnizca pazar) ----
// Duzenleme modunda kutuya dokununca: surukle-birakin erisilebilir karsiligi
function BlockMenuSheet({ title, index, count, size, canResize, onMove, onResize, onRemove, onClose }) {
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
        <button className="list-row" style={{ color: 'var(--red)' }} onClick={onRemove}>
          Kaldır
        </button>
      </div>
    </Sheet>
  );
}

// Halka ortasindaki yuzde (yer darsa yalnizca sayi)
const pctLabel = (v) => `${Math.round(v * 100)}`;

// Sayili aliskanliga deger girme (menudeki "Miktarı Gir")
function ValueSheet({ h, onSave, onClose }) {
  const [text, setText] = useState(String(h.log?.value ?? 0));
  const n = Number(text.replace(',', '.'));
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
        <span className="badge badge-mono">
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
  const [error, setError] = useState('');
  useEffect(() => {
    dayApi
      .week()
      .then(setDays)
      .catch((e) => setError(e.message));
  }, []);
  const label = (d, i) => (i === 0 ? 'Bugün' : i === 1 ? `Dün · ${new Date(d + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'long' })}` : new Date(d + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'long' }));
  return (
    <Sheet title="Bu hafta" onClose={onClose}>
      <div className="sub">Unuttuğun bir günü 2 gün içinde düzeltebilirsin.</div>
      <Alert>{error}</Alert>
      {!days && !error && <Skeleton height={44} count={4} />}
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
  // Baska gune gecerken veri bir an bosalir; serit kaybolmasin diye sunucunun son soyledigi bugun tutulur
  const [today, setToday] = useState(null);
  if (data && data.today !== today) setToday(data.today);
  const dayStrip = <DayStrip today={today} selected={pastDay ?? today} onPick={(day) => setParams(day ? { gun: day } : {})} onWeek={() => setSheet('week')} />;
  const [menu, setMenu] = useState(null);
  const [valueFor, setValueFor] = useState(null); // deger girilen sayili aliskanlik
  const [blockMenu, setBlockMenu] = useState(null); // duzenleme modunda dokunulan kutu (erisilebilir tasima menusu)
  const [closed, setClosed] = useState({});
  const [sheet, setSheet] = useState(null); // 'close' | 'news' | 'week' | 'category' | 'add'
  const [editing, setEditing] = useState(false); // Bugun'u duzenle: bloklari sirala, kaldir
  useEffect(() => {
    if (!editing) return;
    const onKey = (e) => e.key === 'Escape' && setEditing(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);
  const [toast, toastView] = useToast();
  const { prefs: p, loaded: prefsLoaded, update: updatePrefs } = usePrefs();
  const { markTip } = useTips();
  const { user } = useAuth();
  const cacheKey = `${LAYOUT_CACHE}.${user.id}`;
  const [cachedLayout] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(cacheKey));
    } catch {
      return null; // bozuk kopya: tercihler gelince duzelir
    }
  });
  useEffect(() => {
    if (prefsLoaded) localStorage.setItem(cacheKey, JSON.stringify({ layout: p.todayLayout ?? null, sizes: p.todaySizes ?? null }));
  }, [prefsLoaded, p.todayLayout, p.todaySizes, cacheKey]);
  // Eklenebilecek ve eklenmis ortak projeler (Arkadaslar modulu kapaliysa istek gitmez)
  const friendsOn = p.modFriends !== false;
  const { data: projectData, error: projectError } = useQuery(friendsOn ? 'activities' : 'activities:off', () => (friendsOn ? activityApi.list() : Promise.resolve({ activities: [] })));
  // Eklenebilecek ve eklenmis gruplar; arkadas gruplari istegi Gruplar ekraniyla ortaktir
  const { data: circleData, error: circleError, reload: reloadGroups } = useQuery(friendsOn ? 'groups' : 'groups:off', () => (friendsOn ? circleApi.groups() : Promise.resolve({ groups: [] })));
  const { data: classData, error: classError } = useQuery(friendsOn ? 'classes' : 'classes:off', () => (friendsOn ? classApi.list() : Promise.resolve({ classes: [] })));
  // Yeni durtme gelince ya da bildirimden geri durtunce grup kutulari da yenilensin
  useEffect(() => {
    window.addEventListener(NEWS_EVENT, reloadGroups);
    return () => window.removeEventListener(NEWS_EVENT, reloadGroups);
  }, [reloadGroups]);
  const news = useOutletContext(); // arkadaslardan gelenler (TabsLayout)
  const newsCount = news.pokes.length + (p.modGames !== false ? news.turns : 0); // alt menudeki noktayla ayni kural
  // "Bugun'u duzenle" ayari ve modul birlikte acik olmali
  const prefs = {
    ...p,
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
        if (s.broken) navigate('/seri', { replace: true });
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
    if (completes) navigator.vibrate?.(20); // aliskanlik tamamlandi: kisa titresim
    play(ringFull ? 'ringFull' : completes ? 'done' : (isSuccess(prev) && !isSuccess(next)) || (next.value ?? 0) < (prev?.value ?? 0) ? 'undo' : 'tap');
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
    // Sayili aliskanlik: her dokunus ekler; hedef dolunca "tamamlandi" olur ama sayim surer (30 / 20).
    // Sifirlamak icin menudeki "Sifirla" ya da "Miktarı Gir"; yeni gun zaten 0'dan baslar.
    if (isCounter(h)) {
      const n = capOf(h, +(value + stepOf(h)).toFixed(1));
      if (n <= value) return toast(`${h.name} tamamlandı · ${value} / ${h.target}`); // hedefte duruyor: gereksiz istek gitmez
      const full = n >= h.target;
      const status = full ? 'done' : (h.log?.status ?? null); // tamamlanmis olan eklemeyle geri acilmaz
      const msg = full && !isSuccess(h.log) ? `${h.name} tamamlandı · ${n} / ${h.target}` : `+${stepOf(h)} ${unitOf(h)} · ${n} / ${h.target}`;
      return saveLog(h, { value: n, status }, msg);
    }
    // Digerlerinde tamamlanmisa dokunmak isareti kaldirir ("Geri al" ile geri alinir)
    if (isSuccess(h.log)) return saveLog(h, { value: 0, status: null }, `${h.name} sıfırlandı`);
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

  // Sira: aliskanligi kategorisindeki komsusunun yerine tasir
  const saveOrder = useHabitOrder((e) => {
    toast(`Sıra kaydedilemedi: ${e.message}`);
    load();
  });
  const moveTo = (id, targetId) => {
    const next = moveHabit(data.habits, id, targetId);
    setData((d) => ({ ...d, habits: next }));
    saveOrder(next);
    play('tap');
    markTip('today-order');
  };
  const dragHabit = useDragSort(moveTo);

  // Kaydirarak ya da menuden silme: once onay, aliskanlik ve tum gecmisi kalici olarak silinir
  const [removing, setRemoving] = useState(null);
  const remove = async () => {
    const h = removing;
    setRemoving(null);
    try {
      await habitApi.remove(h.id);
      setData((d) => ({ ...d, habits: d.habits.filter((x) => x.id !== h.id) }));
      toast(`${h.name} silindi`);
    } catch (e) {
      toast(e.message);
    }
  };

  const archive = async (h) => {
    setMenu(null);
    try {
      await habitApi.archive(h.id);
      setData((d) => ({ ...d, habits: d.habits.filter((x) => x.id !== h.id) }));
      toast(`${h.name} arşivlendi`, async () => {
        try {
          await habitApi.restore(h.id);
          load();
        } catch (e) {
          toast(e.message || 'Geri alınamadı. Arşivden geri getirebilirsin.');
        }
      });
    } catch (e) {
      toast(e.message);
    }
  };

  if (!data) {
    return (
      <Screen className="today-glass">
        <TodayHead day={pastDay ?? today} />
        {dayStrip}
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

  // Arasinda tasinabilecegi satirlar. Bitenler listenin altina indigi icin (zincirli kategori haric) bitenler kendi icinde tasinir.
  const peersOf = (g, h) => (g.chain ? g.visible : g.visible.filter((x) => isSuccess(x.log) === isSuccess(h.log))).map((x) => x.id);

  // Kullanici duzeni: null ise hic duzenlenmemis, varsayilan pano gosterilir
  // Duzen once cihazdaki kopyadan, tercihler gelince hesaptan okunur (acilista varsayilan duzen yanip sonmesin)
  const saved = prefsLoaded ? { layout: p.todayLayout ?? null, sizes: p.todaySizes ?? null } : (cachedLayout ?? { layout: null, sizes: null });
  const custom = Array.isArray(saved.layout);
  const sizes = saved.sizes;
  const ids = withGroups(custom ? saved.layout : DEFAULT_LAYOUT, circleData?.groups);
  const projects = projectData?.activities ?? [];
  const projectOf = (id) => projects.find((a) => a.id === projectIdOf(id));
  const circleOf = (id) => circleData?.groups.find((g) => g.id === groupIdOf(id));
  const classOf = (id) => classData?.classes.find((c) => c.id === groupIdOf(id));
  const groupsLoaded = Boolean(circleData && classData);
  const titleOf = (id) => projectOf(id)?.title ?? (circleOf(id) ? (circleOf(id).name ?? 'Arkadaş grubu') : classOf(id)?.name) ?? widgetOf(id).title;
  // Proje karti: liste inene kadar yer tutar; proje bittiyse ya da liste alinamadiysa (or. gruptan ayrilinca) gizlenir
  const shown = (id) => {
    if (!widgetOn(p, id)) return false;
    if (id === GROUPS_SLOT) return !circleData && !circleError;
    if (id === 'todos' && !custom) return Boolean(circleData?.groups.length); // grubu olmayana bos kutu gosterilmez; kendisi eklediyse hep durur
    if (groupIdOf(id)) return Boolean(circleOf(id) || classOf(id)) || (!groupsLoaded && !circleError && !classError);
    if (!projectIdOf(id)) return true;
    return projectData ? projectOf(id)?.status === 'active' : !projectError;
  };
  const layout = ids.filter(shown);
  // Gosterilmeyen kutular duzende saklanir: modul acilinca ya da proje yeniden acilinca donerler.
  // Kaldirilmis kutular ve silinmis projeler bir sonraki kayitta duzenden duser.
  const gone = (id) =>
    !widgetOf(id) ||
    (friendsOn && projectData && projectIdOf(id) && !projectOf(id)) ||
    (friendsOn && groupsLoaded && groupIdOf(id) && !circleOf(id) && !classOf(id));
  const hidden = ids.filter((id) => !shown(id) && (id === GROUPS_SLOT || (custom && !gone(id))));
  const editItems = layout;
  // Gunu degerlendir aksam cikar; bugun zaten kaydedildiyse kalir. Duzenlerken hep gorunur ki tasinabilsin.
  // Dunku soz varsa kutu gunduz yalnizca onu gosterir. (Sayfa duzenli yenilendigi icin saat gelince kendiliginden cikar.)
  const reviewOn = isToday && (editing || Boolean(data.dayNote) || new Date().getHours() >= EVENING_HOUR);
  const visibleItems = layout.filter((id) => id !== 'evening' || reviewOn || data.promise);
  // Siradaki: listede yapilmamis ilk aliskanlik
  const next = groups.flatMap((g) => g.list).find((h) => !isSuccess(h.log));
  const saveLayout = (next) => updatePrefs({ todayLayout: toSaved([...next, ...hidden]) });
  const resize = (id) => {
    if (!resizable(id) || id === GROUPS_SLOT) return;
    // Duzende olmayan projelerin ve gruplarin boyutu birikmesin
    const kept = Object.entries(sizes ?? {}).filter(([x]) => !(projectIdOf(x) || groupIdOf(x)) || ids.includes(x));
    updatePrefs({ todaySizes: { ...Object.fromEntries(kept), [id]: sizeOf(sizes, id) === 'small' ? 'wide' : 'small' } });
    play('tap');
  };
  const removeWidget = (id) => {
    setBlockMenu(null);
    saveLayout(editItems.filter((x) => x !== id));
    toast(`${titleOf(id)} kaldırıldı`, () => saveLayout(editItems));
  };
  const moveWidget = (id, by) => {
    const i = editItems.indexOf(id);
    if (i + by < 0 || i + by >= editItems.length) return;
    saveLayout(move(editItems, i, i + by));
    play('tap');
  };
  const addWidget = (id) => {
    setSheet(null);
    saveLayout([...editItems, id]);
    play('tap');
    toast(`${titleOf(id)} eklendi`);
  };
  const addable = [
    ...Object.keys(WIDGETS).map((id) => ({ id, ...WIDGETS[id] })),
    ...(circleData?.groups ?? []).map((g) => ({
      ...widgetOf(groupWidget(g.id)),
      id: groupWidget(g.id),
      title: g.name ?? 'Arkadaş grubu',
      desc: g.name ? 'Arkadaş grubu' : g.members.filter((m) => !m.me).map((m) => m.name).join(', ') || 'Henüz kimse yok',
    })),
    ...(classData?.classes ?? []).map((c) => ({ ...widgetOf(groupWidget(c.id)), id: groupWidget(c.id), title: c.name, desc: wordsFor(c.type).label })),
    ...projects.filter((a) => a.status === 'active').map((a) => ({ ...widgetOf(projectWidget(a.id)), id: projectWidget(a.id), title: a.title })),
  ].filter((w) => widgetOn(p, w.id) && !editItems.includes(w.id));
  const canAdd = addable.length > 0;
  const program = programState(p);
  const chevron = (
    <span style={{ color: 'var(--sub2)', display: 'flex' }}>
      <Sf name="chevron.right" size={16} stroke={2.2} />
    </span>
  );
  // Kisayol blogu: kucukken kutucuk, tek basina kalinca satir
  const shortcut = (id, to, text) => (wide) => <ShortcutBlock title={WIDGETS[id].title} text={text} to={to} icon={WIDGETS[id].icon} color={WIDGETS[id].color} wide={wide} />;

  // Bloklar: tam genislikte mi cizildigini alanlar fonksiyon
  const blocks = {
    ring: (wide) => <RingBlock habits={habits} next={next} isToday={isToday} wide={wide} />,
    streak: (wide) => <StreakBlock streak={data.streak} wide={wide} />,
    next: (wide) => <NextBlock habit={next} wide={wide} onTap={() => next && onTap(next)} />,
    todos: (wide) => <MyTodosBlock wide={wide} />,
    heatmap: (wide) => <HeatmapBlock wide={wide} />,
    reminder: <ReminderBlock toast={toast} />,
    focus: shortcut('focus', '/odak-seansi', 'Süre tut ve çalış'),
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

    evening: (
      <GlassCard className="blk-stack">
        {data.promise && (
          <button
            className={`row-card promise-card ${data.promise.done ? 'done' : ''}`}
            aria-pressed={data.promise.done}
            aria-label={`${isToday ? 'Dün' : 'Önceki gün'} kendine söz verdin: ${data.promise.text}. ${data.promise.done ? 'Yapıldı' : 'Yapıldı olarak işaretle'}`}
            onClick={togglePromise}
          >
            <span className={data.promise.done ? 'badge' : 'badge badge-mono'} style={data.promise.done ? { background: 'var(--green)' } : undefined}>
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

        {reviewOn && (
          <button className="row-card" style={{ marginTop: 4 }} onClick={() => setSheet('close')}>
            <span className="badge badge-mono">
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
      </GlassCard>
    ),

    habits: (
      <GlassCard className="blk-habits">
        <div className="habits-head">
          <h2>Alışkanlıklar</h2>
          <Link to="/aliskanliklar" className="habits-link">
            Düzenle
          </Link>
        </div>

        {!habits.length && (
          <div className="empty" style={{ gap: 8, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{isToday ? 'Henüz alışkanlık eklemedin' : 'Bu gün için alışkanlık yok'}</div>
            <div className="sub">Örneğin su içmek, kitap okumak ya da yürümek. Eklediğin alışkanlıkları her gün burada işaretlersin.</div>
            <Link to="/aliskanlik/yeni" className="grad-btn" style={{ marginTop: 8, justifyContent: 'center' }}>
              İlk Alışkanlığını Ekle
            </Link>
            <Link to="/baslangic?bolum=hedef" className="nav-btn" style={{ alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
              Bana Öneri Ver
            </Link>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {groups.map((g) => {
            const key = g.id ?? 'other';
            const open = !closed[key];
            return (
              <div key={key} style={{ display: 'flex', flexDirection: 'column' }}>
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
                  <div className="ghabit-list">
                    {g.visible.map((h, i) => (
                      <HabitRow
                        key={h.id}
                        h={h}
                        onGrab={(e, onLift) => dragHabit(e, h.id, peersOf(g, h), onLift)}
                        menuOpen={menu === h.id}
                        onMenu={() => setMenu(menu === h.id ? null : h.id)}
                        onTap={() => onTap(h)}
                        onLong={() => setMenu(h.id)}
                        onSwiped={() => markTip('today-swipe')}
                        onValue={() => {
                          setMenu(null);
                          setValueFor(h.id);
                        }}
                        onFull={() => saveLog(h, { value: isCounter(h) ? Math.max(h.target, h.log?.value ?? 0) : h.log?.value ?? 0, status: 'done' }, `${h.name} tamamlandı`)}
                        onReset={() => saveLog(h, { value: 0, status: null }, `${h.name} sıfırlandı`)}
                        onMini={() => saveLog(h, { value: h.log?.value ?? 0, status: 'mini' }, `${h.name}: kolay hali yapıldı`)}
                        onArchive={() => archive(h)}
                        onDelete={() => {
                          setMenu(null);
                          setRemoving(h);
                        }}
                        chained={g.chain && i < g.visible.length - 1}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {prefs.categories && (
            <button className="dashed-btn" style={{ marginTop: 10 }} onClick={() => setSheet('category')}>
              + Yeni Kategori
            </button>
          )}
        </div>
      </GlassCard>
    ),
  };

  return (
    <Screen className="today-glass">
      {editing ? (
        <div className="today-head">
          <h1 className="today-title">Düzenle</h1>
          <div className="today-actions">
            {canAdd && (
              <button className="glass-pill icon-pill" aria-label="Kutu ekle" onClick={() => setSheet('add')}>
                <Sf name="plus" size={20} stroke={2.4} />
              </button>
            )}
            {p.glass && (
              <button className="glass-pill icon-pill palette-btn" aria-label="Renk paleti" aria-pressed={sheet === 'palette'} onClick={() => setSheet(sheet === 'palette' ? null : 'palette')}>
                <Sf name="paintpalette" size={20} stroke={2} />
              </button>
            )}
            <button
              className="grad-btn"
              onClick={() => {
                setEditing(false);
                if (sheet === 'palette') setSheet(null); // palet acikken Bitti onu da kapatir
              }}
            >
              Bitti
            </button>
          </div>
        </div>
      ) : (
        <>
          <TodayHead day={data.day} onDate={() => setSheet('week')}>
            <button className="glass-pill icon-pill today-bell" aria-label={newsCount ? 'Bildirimler, yeni var' : 'Bildirimler'} onClick={() => setSheet('news')}>
              <Sf name="bell" size={20} stroke={2} />
              {newsCount > 0 && <i className="tab-dot" />}
            </button>
          </TodayHead>
          {dayStrip}
        </>
      )}
      {/* Ilk karsilasmada, uygulamanin her acilisinda en fazla biri */}
      {!editing && isToday && (
        <Tip
          screen="today"
          show={[
            visibleItems.includes('habits') && habits.some((h) => h.kind === 'build') && 'today-check',
            layout.length > 0 && 'today-boxes',
            visibleItems.includes('habits') && habits.length > 0 && 'today-past',
            visibleItems.includes('habits') && habits.length > 1 && 'today-order',
            visibleItems.includes('habits') && habits.length > 0 && 'today-swipe',
          ].filter(Boolean)}
        />
      )}

      {!isToday && (
        <div className="banner">
          <span>Bu günü düzenliyorsun.</span>
          <button className="nav-btn" style={{ fontSize: 15, minHeight: 32 }} onClick={() => setParams({})}>
            Bugün’e Dön
          </button>
        </div>
      )}

      {/* Haftalik odak testi duzenden bagimsiz: her pazar kendiliginden cikar */}
      {!editing && isToday && isSunday(data.today) && <FocusTestCard />}

      {editing || layout.length ? (
        <>
          <TodayGrid
            items={editing ? editItems : visibleItems}
            editing={editing}
            titleOf={titleOf}
            renderBlock={(id, wide) => {
              if (projectIdOf(id)) return <ProjectBlock a={projectOf(id)} />;
              if (groupIdOf(id)) return circleOf(id) ? <FriendTile g={circleOf(id)} /> : classOf(id) ? <ClassTile c={classOf(id)} /> : <GlassCard className="blk" />;
              return typeof blocks[id] === 'function' ? blocks[id](wide) : blocks[id];
            }}
            onStartEdit={() => {
              setEditing(true);
              markTip('today-boxes'); // basili tutmayi kendisi buldu
            }}
            sizes={sizes}
            onChange={saveLayout}
            onResize={resize}
            onRemove={removeWidget}
            onMenu={setBlockMenu}
          />
          {editing ? (
            <EditControls
              items={editItems}
              canAdd={canAdd}
              showCompleted={prefs.showCompleted}
              onAdd={() => setSheet('add')}
              onShowCompleted={(v) => updatePrefs({ showCompleted: v })}
              onReset={() => setSheet('reset')}
            />
          ) : (
            <button className="glass-pill today-edit" onClick={() => setEditing(true)}>
              Düzenle
            </button>
          )}
        </>
      ) : (
        <button className="today-add" onClick={() => setSheet('add')}>
          <Sf name="plus" size={40} stroke={2.2} />
          Ekle
        </button>
      )}

      {removing && (
        <Sheet title="Alışkanlık silinsin mi?" action="Vazgeç" onClose={() => setRemoving(null)}>
          <div className="sub">“{removing.name}” ve tüm geçmişi kalıcı olarak silinir. Yalnızca ara vermek istiyorsan arşivle; geçmişi silinmez.</div>
          <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} onClick={remove}>
            Kalıcı Olarak Sil
          </button>
        </Sheet>
      )}
      {toastView}
      {valueFor && habits.some((h) => h.id === valueFor) && (
        <ValueSheet
          h={habits.find((h) => h.id === valueFor)}
          onClose={() => setValueFor(null)}
          onSave={(typed) => {
            const h = habits.find((x) => x.id === valueFor);
            setValueFor(null);
            const n = capOf(h, typed);
            const status = n >= h.target ? 'done' : h.log?.status === 'mini' ? 'mini' : null;
            saveLog(h, { value: n, status }, `${h.name} · ${n} / ${h.target}`);
          }}
        />
      )}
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
            if (first) navigate(`/kutlama?seri=${data.streak}`, { replace: true });
            else toast('Güncellendi');
          }}
        />
      )}
      {sheet === 'news' && <LazySheet><NewsSheet onClose={() => setSheet(null)} /></LazySheet>}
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
      {blockMenu && editItems.includes(blockMenu) && (
        <BlockMenuSheet
          title={titleOf(blockMenu)}
          index={editItems.indexOf(blockMenu)}
          count={editItems.length}
          size={sizeOf(sizes, blockMenu)}
          canResize={resizable(blockMenu)}
          onMove={(by) => moveWidget(blockMenu, by)}
          onResize={() => resize(blockMenu)}
          onRemove={() => removeWidget(blockMenu)}
          onClose={() => setBlockMenu(null)}
        />
      )}
      {sheet === 'palette' && <LazySheet><PaletteSheet onClose={() => setSheet(null)} /></LazySheet>}
      {sheet === 'reset' && (
        <Sheet title="Varsayılan düzene dönülsün mü?" action="Vazgeç" onClose={() => setSheet(null)}>
          <div className="sub">Kutuların sırası, boyutları ve eklediğin ya da kaldırdığın kutular sıfırlanır. Alışkanlıkların ve kayıtların silinmez.</div>
          <button
            className="grad-btn"
            style={{ justifyContent: 'center' }}
            onClick={() => {
              setSheet(null);
              updatePrefs({ todayLayout: null, todaySizes: null });
              toast('Varsayılan düzene dönüldü');
            }}
          >
            Varsayılana Dön
          </button>
        </Sheet>
      )}
      {sheet === 'add' && <AddSheet options={addable} onAdd={addWidget} onClose={() => setSheet(null)} />}
    </Screen>
  );
}
