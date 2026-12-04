import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { circleApi, dayApi, habitApi } from '../../core/api.js';
import { useQuery } from '../../core/useQuery.js';
import { MEMBER_COLORS } from '../circle/CirclePage.jsx';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { useAuth } from '../../core/AuthContext.jsx';
import { Screen, Sheet, Skeleton, Switch, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ICONS, dayTitle, isCounter, isShield, isSuccess, stepOf, todaySubtitle, unitOf } from '../habits/habitMeta.js';
import PageHeader from './PageHeader.jsx';

const R = 80;
const CIRC = 2 * Math.PI * R; // 502.7
const STREAK_SEEN = 'halka.streakSeen';

// ---- Gunun halkasi ----
function DayRing({ done, total }) {
  const frac = total ? done / total : 0;
  const pct = Math.round(frac * 100);
  const a = frac * 2 * Math.PI;
  return (
    <Link to="/gelisim" className={`ring ${pct === 100 ? 'glow' : ''}`} aria-label={`Halka yüzde ${pct}: ${total} alışkanlıktan ${done} tamam. Gelişimi aç.`}>
      <svg width="196" height="196" viewBox="0 0 196 196" aria-hidden="true">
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
function HabitRow({ h, menuOpen, onMenu, onTap, onFull, onMini, onArchive, chainTo }) {
  const done = isSuccess(h.log);
  const counter = isCounter(h);
  const frac = done ? 1 : counter ? Math.min(1, (h.log?.value ?? 0) / h.target) : 0;
  const tapLabel = done
    ? `${h.name} geri al`
    : counter
      ? `+${stepOf(h)} ${unitOf(h)}`
      : isShield(h)
        ? h.kind === 'quit'
          ? 'Bugün uzak durdum'
          : 'Sınırda kaldım'
        : 'Seçenekler';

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
          {done ? (
            <span className="tick">
              <Sf name="checkmark" size={18} stroke={2.6} />
            </span>
          ) : counter ? (
            <CounterRing frac={frac} />
          ) : isShield(h) ? (
            <span className="shield">{h.kind === 'quit' ? 'Uzak Durdum' : 'Sınırda Kaldım'}</span>
          ) : (
            <span className="empty-circle" />
          )}
        </button>
        {menuOpen && (
          <>
            <button className="click-away" aria-label="Menüyü kapat" onClick={onMenu} />
            <div className="row-menu" role="menu">
              <button role="menuitem" className="strong" onClick={onFull}>
                Tamamını Yaptım
              </button>
              {h.kind === 'build' && (
                <button role="menuitem" onClick={onMini}>
                  Mini Halini Yaptım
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

// ---- Pencereler ----
const MOODS = [
  { id: 'hard', label: 'Zor', color: '#ff453a' },
  { id: 'flat', label: 'Durgun', color: '#8e8e93' },
  { id: 'good', label: 'İyi', color: '#30d158' },
  { id: 'great', label: 'Harika', color: '#0A84FF' },
];

function CloseDaySheet({ day, onClose, onDone }) {
  const [mood, setMood] = useState(null);
  const [intention, setIntention] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await dayApi.close({ day, mood, intention });
      onDone();
    } catch {
      setBusy(false);
    }
  };
  return (
    <Sheet title="Günü Kapat" onClose={onClose}>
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
        Yarın için tek niyet
      </label>
      <input id="niyet" className="input-plain" maxLength={100} placeholder="Örn. Sabah ilk saat ekransız" value={intention} onChange={(e) => setIntention(e.target.value)} />
      <button className="btn btn-primary" style={{ height: 56, borderRadius: 28 }} disabled={busy} onClick={submit}>
        Günü Kapat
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
      await habitApi.createCategory(value);
      onCreated(value);
    } catch {
      onClose();
    }
  };
  return (
    <Sheet title="Yeni Kategori" action="Vazgeç" onClose={onClose}>
      <div className="sub">Kendi kategorini oluştur; alışkanlıklarını istediğin gruba ekleyebilirsin.</div>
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

const TODAY_TOGGLES = [
  ['showCraving', 'Canım çekiyor düğmesi'],
  ['showCircle', 'Çember satırı'],
  ['showEvening', 'Akşam kapanışı'],
  ['showCompleted', 'Tamamlananları göster'],
];

function LayoutSheet({ prefs, onChange, onClose }) {
  return (
    <Sheet title="Bugün’ü Düzenle" onClose={onClose}>
      <div className="sub">Bugün ekranında ne görmek istediğini seç.</div>
      <div className="list-card" style={{ background: 'var(--field)' }}>
        {TODAY_TOGGLES.map(([key, label]) => (
          <div key={key} className="setting-row">
            <span>{label}</span>
            <Switch checked={prefs[key]} onChange={(v) => onChange({ [key]: v })} label={label} />
          </div>
        ))}
      </div>
      <Link to="/moduller" className="link" style={{ alignSelf: 'center', fontSize: 16, minHeight: 44, display: 'flex', alignItems: 'center' }}>
        Tüm Modüller ve Uygulama Düzeni
      </Link>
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
  const [menu, setMenu] = useState(null);
  const [closed, setClosed] = useState({});
  const [sheet, setSheet] = useState(null); // 'close' | 'week' | 'category' | 'layout'
  const [toast, toastView] = useToast();
  const { prefs: p, loaded: prefsLoaded, update: updatePrefs } = usePrefs();
  const { user } = useAuth();
  // "Bugun'u duzenle" ayari ve modul birlikte acik olmali
  const prefs = {
    ...p,
    showCraving: p.showCraving !== false && p.modCraving !== false,
    showCircle: p.showCircle !== false && p.modCircle !== false,
    showEvening: p.showEvening !== false && p.modEvening !== false,
    showCompleted: p.showCompleted !== false,
    categories: p.modCategories !== false,
  };

  // Yeni kullanici: ilk acilis akisina yonlendir (alışkanligi yoksa ve henuz gecmediyse)
  useEffect(() => {
    if (prefsLoaded && !p.onboarded && data && !data.habits.length && data.day === data.today) navigate('/baslangic', { replace: true });
  }, [prefsLoaded, p.onboarded, data, navigate]);

  // Cember satiri: diger uyelerin bas harfleri
  const circleQuery = useQuery(prefs.showCircle ? 'circle' : 'circle:off', () => (prefs.showCircle ? circleApi.get() : Promise.resolve(null)));
  const circle = circleQuery.data?.circle ?? null;

  // Dun halka bos kaldiysa (gunde bir kez) "seri kirildi" anini goster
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
    try {
      const saved = await sendLog(h.id, { day: data.day, ...next });
      if (!isLatest()) return; // arkadan yeni dokunus geldi; ekrani o belirler
      patchHabit(h.id, saved);
      const undo = async () => {
        latest.current.set(h.id, n + 1);
        patchHabit(h.id, prev);
        await sendLog(h.id, { day: data.day, value: prev?.value ?? 0, status: prev?.status ?? null }).catch(load);
      };
      toast(message, undo);
      const willComplete = data.habits.every((x) => (x.id === h.id ? isSuccess(next) : isSuccess(x.log)));
      if (willComplete && isSuccess(next)) navigator.vibrate?.(30); // halka doldu: tek titresim
    } catch (e) {
      if (!isLatest()) return;
      patchHabit(h.id, prev);
      toast(e.message);
    }
  };

  const onTap = (h) => {
    const value = h.log?.value ?? 0;
    if (isSuccess(h.log)) {
      const back = isCounter(h) ? Math.max(0, h.target - stepOf(h)) : 0;
      return saveLog(h, { value: back, status: null }, `${h.name} geri alındı`);
    }
    if (isCounter(h)) {
      const n = value + stepOf(h);
      const full = n >= h.target;
      return saveLog(h, { value: n, status: full ? 'done' : null }, full ? `${h.name} tamamlandı` : `+${stepOf(h)} ${unitOf(h)} · ${n} / ${h.target}`);
    }
    if (isShield(h)) return saveLog(h, { value, status: 'done' }, h.kind === 'quit' ? 'Bugün de uzak durdun' : 'Sınırda kaldın');
    setMenu(menu === h.id ? null : h.id);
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
    .filter((g) => g.id !== null || g.list.length);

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
          prefs.showCraving && (
            <Link to="/canim-cekiyor" className="pill">
              <Sf name="water.waves" size={18} stroke={2} />
              Canım Çekiyor
            </Link>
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

      <div className="card ring-card">
        <DayRing done={done} total={habits.length} />
        <div className="ring-links">
          <Link to="/gelisim" style={{ color: 'var(--acc)' }}>
            <Sf name="flame" size={18} stroke={2.2} />
            {data.streak} gün seri
          </Link>
          {prefs.showCircle && (
            <Link to="/cember">
              <span className="avatars" aria-hidden="true">
                {circle?.members.some((m) => !m.me) ? (
                  circle.members
                    .map((m, i) => ({ ...m, color: MEMBER_COLORS[i % MEMBER_COLORS.length] }))
                    .filter((m) => !m.me)
                    .slice(0, 3)
                    .map((m) => (
                      <span key={m.id} style={{ background: m.color }}>
                        {m.name.charAt(0).toLocaleUpperCase('tr-TR')}
                      </span>
                    ))
                ) : (
                  <span style={{ background: '#ff375f' }}>+</span>
                )}
              </span>
              {circle ? 'Çemberin' : 'Çember kur'}
              {circle?.supportReceived > 0 && <i className="dot" style={{ background: '#ff375f' }} aria-label="yeni yanındayım" />}
            </Link>
          )}
        </div>
      </div>

      {prefs.showEvening && isToday && (
        <button className="row-card" style={{ marginTop: 4 }} onClick={() => setSheet('close')}>
          <span className="badge" style={{ background: '#5e5ce6' }}>
            <Sf name="moon" size={20} />
          </span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 19, fontWeight: 600 }}>Akşam kapanışı</span>
            <span className="sub" style={{ display: 'block' }}>
              19:00’dan sonra · 1 dakika sürer
            </span>
          </span>
          <span style={{ color: 'var(--sub2)', display: 'flex' }}>
            <Sf name="chevron.right" size={16} stroke={2.2} />
          </span>
        </button>
      )}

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
          <div style={{ fontSize: 20, fontWeight: 700 }}>{isToday ? 'Halkan seni bekliyor' : 'Bu gün için alışkanlık yok'}</div>
          <div className="sub">Küçük bir şeyle başla: bir bardak su, bir sayfa kitap ya da beş dakikalık yürüyüş.</div>
          <Link to="/aliskanlik/yeni" className="btn btn-primary" style={{ marginTop: 8 }}>
            İlk Alışkanlığını Ekle
          </Link>
          <Link to="/baslangic" className="nav-btn" style={{ alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
            Bana Öneri Ver
          </Link>
        </div>
      )}

      {/* Ilk gun ipucu: mini hal de seriyi korur */}
      {isToday && habits.length > 0 && done === 0 && user.createdAt?.slice(0, 10) === new Date().toISOString().slice(0, 10) && (
        <div className="banner" style={{ alignItems: 'flex-start' }}>
          <Sf name="lightbulb" size={20} stroke={2} style={{ color: '#ff9f0a', flex: 'none' }} />
          <span>
            <b>İpucu:</b> Zor bir günde satırın adına dokun ve “Mini Halini Yaptım” de. Mini hal de seriyi korur.
          </span>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {groups.map((g) => {
          const key = g.id ?? 'other';
          const open = !closed[key] && g.list.length > 0;
          return (
            <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
              {g.name && (
                <button className="group-head" aria-expanded={open} onClick={() => setClosed((c) => ({ ...c, [key]: open }))}>
                  <span className="name">
                    {g.name}
                    {g.chain && <span className="chain-badge">⛓ zincir</span>}
                  </span>
                  <span className="count">{g.list.length ? `${g.doneCount}/${g.list.length}` : 'boş'}</span>
                  <span className="chev" style={{ transform: `rotate(${open ? 0 : -90}deg)` }}>
                    <Sf name="chevron.down" size={16} stroke={2.6} />
                  </span>
                </button>
              )}
              {!g.list.length && g.id && g.id !== 'all' && (
                <Link to={`/aliskanlik/yeni?kategori=${g.id}`} className="dashed-btn" style={{ borderRadius: 22, padding: 16, fontSize: 15 }}>
                  + Bu kategoriye alışkanlık ekle
                </Link>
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
                      onFull={() => saveLog(h, { value: isCounter(h) ? h.target : h.log?.value ?? 0, status: 'done' }, `${h.name} tamamlandı`)}
                      onMini={() => saveLog(h, { value: h.log?.value ?? 0, status: 'mini' }, 'Mini hal de sayılır')}
                      onArchive={() => archive(h)}
                      chainTo={g.chain && i < g.visible.length - 1 ? g.visible[i + 1].color : null}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <button className="nav-btn" style={{ marginTop: 4, fontSize: 16, fontWeight: 600, alignSelf: 'center' }} onClick={() => setSheet('layout')}>
          Bugün’ü Düzenle
        </button>
        {prefs.categories && (
          <button className="dashed-btn" style={{ marginTop: 6 }} onClick={() => setSheet('category')}>
            + Yeni Kategori
          </button>
        )}
      </div>

      {toastView}
      {sheet === 'close' && <CloseDaySheet day={data.day} onClose={() => setSheet(null)} onDone={() => navigate(`/kutlama?seri=${data.streak}`)} />}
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
          onCreated={(name) => {
            setSheet(null);
            toast(`${name} kategorisi eklendi`);
            load();
          }}
        />
      )}
      {sheet === 'layout' && (
        <LayoutSheet
          prefs={Object.fromEntries(TODAY_TOGGLES.map(([k]) => [k, p[k] !== false]))}
          onChange={updatePrefs}
          onClose={() => setSheet(null)}
        />
      )}
    </Screen>
  );
}
