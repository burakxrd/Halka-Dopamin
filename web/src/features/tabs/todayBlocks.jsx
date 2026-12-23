import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { activityApi, progressApi } from '../../core/api.js';
import { useQuery } from '../../core/useQuery.js';
import { GlassCard, ProgressRing } from '../../ui/glass.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ICONS, isCounter, isSuccess, unitOf } from '../habits/habitMeta.js';
import { useAvatar } from '../friends/useAvatar.js';
import { CountdownText } from '../workspace/Countdown.jsx';
import { endsLabel, progressText } from '../workspace/activityMeta.js';
import { RingWeek, dayLetter, useRingWeek } from './RingWeek.jsx';

// Cam Bugun panosunun kutulari. Her kutu kendi verisini okur; TodayPage yalnizca yerlesimi kurar.

// Aliskanligin bugunku ilerlemesi (0..1): tamam 1, sayili olan deger/hedef, digerleri 0
export const progressOf = (h) => (isSuccess(h.log) ? 1 : isCounter(h) ? Math.min(1, (h.log?.value ?? 0) / h.target) : 0);

const pct = (v) => Math.round(v * 100);

// Kutu ustundeki kucuk baslik
const Label = ({ children, right }) => (
  <div className="blk-head">
    <span className="blk-label">{children}</span>
    {right && <span className="blk-label strong">{right}</span>}
  </div>
);

// ---- Gunun halkasi: cember ortalama ilerleme kadar dolar (yarim kalan isler dahil), icinde tamamlanan sayisi yazar ----
// Uzun halde solda gunun durumu ve siradaki aliskanlik, sagda cember; dar halde cember ustte.
const ringTitle = (done, total, isToday, off) => {
  if (!total) return 'Alışkanlık ekle';
  if (done === total) return isToday ? 'Bugünü tamamladın' : 'Halka doldu';
  if (off) return isToday ? 'Bugün dinleniyorsun' : 'Bu günü atladın';
  if (!isToday) return `${total - done} alışkanlık kaldı`;
  if (!done) return 'Güne başlama zamanı';
  if (done * 2 === total) return 'Bugün yarısına geldin';
  return done * 2 < total ? 'Güzel başladın, devam et' : 'Az kaldı, devam et';
};
// day: gosterilen gun, fills: bugunun halkasi her doldugunda artan sayi (TodayPage)
export function RingBlock({ habits, next, day, fills, isToday, off, wide }) {
  const value = habits.length ? habits.reduce((t, h) => t + progressOf(h), 0) / habits.length : 0;
  const done = habits.filter((h) => isSuccess(h.log)).length;
  const left = habits.length - done;
  const many = habits.length > 9; // "10/10" cembere sigsin
  const { week, away, box, stop } = useRingWeek({ day, fills, left, isToday });
  const face = (big, play) => (
    <>
      <ProgressRing value={value} size={big ? 92 : 84} stroke={11}>
        <span className="ring-pct" style={{ fontSize: many ? 17 : undefined }}>{habits.length ? `${done}/${habits.length}` : 0}</span>
      </ProgressRing>
      <span className="blk-ring-txt">
        {big ? (
          <span className="ring-words">
            <b>{ringTitle(done, habits.length, isToday, off)}</b>
            <span className="blk-sub">{next && !off ? `Sırada: ${next.name}` : 'Günün halkası'}</span>
          </span>
        ) : (
          <span className="ring-words">
            <span className="blk-sub">Günün halkası</span>
            <b>{!habits.length ? 'Alışkanlık ekle' : left ? (off ? 'Gün atlandı' : `${left} alışkanlık kaldı`) : 'Halka doldu'}</b>
          </span>
        )}
      </span>
      {play && <RingWeek days={week} floating={away} onDone={stop} />}
    </>
  );
  return (
    <>
      <GlassCard ref={box} className={`blk blk-ring ${wide ? 'wide' : ''}`} aria-label={`Günün halkası: ${habits.length} alışkanlıktan ${done} tamamlandı, yüzde ${pct(value)} dolu.`}>
        {face(wide, week && !away)}
      </GlassCard>
      {week && away && createPortal(<div className="glass blk blk-ring wide ring-float" aria-hidden="true">{face(true, true)}</div>, document.body)}
    </>
  );
}

// Son gunler: yilin gun listesinden (progress/chain) bugune kadar n gun
const lastDays = (chain, n) => {
  if (!chain) return Array(n).fill(null);
  const i = chain.days.findIndex((d) => d.day === chain.today);
  const list = chain.days.slice(Math.max(0, i - n + 1), i + 1);
  return [...Array(n - list.length).fill(null), ...list]; // yil basinda eksik gunler bos
};
const filled = (d) => d && (d.status === 'full' || d.status === 'mini');

// ---- Seri: guncel seri, son 7 gun, en uzun ----
// Genisken solda sayi, sagda gun harfli 7 sutun; darken altta 7 cizgi.
export function StreakBlock({ streak, wide }) {
  const { data: chain } = useQuery('chain', progressApi.chain);
  const days = lastDays(chain, 7);
  const longest = Math.max(chain?.longest ?? 0, streak);
  const cls = (d, i) => (filled(d) ? (i === days.length - 1 ? 'on now' : 'on') : '');
  return (
    <GlassCard as={Link} to="/bahce" className={`blk ${wide ? 'blk-split' : ''}`} aria-label={`Seri ${streak} gün. En uzun ${longest} gün. Yılın günlerini aç.`}>
      <span className="blk-col">
        <Label>Seri</Label>
        <span className="blk-big">
          <Sf name="flame" size={22} stroke={2} style={{ verticalAlign: '-3px' }} /> {streak} gün
        </span>
        <span className="blk-sub">En uzun: {longest} gün</span>
      </span>
      {wide ? (
        <span className="streak-cols" aria-hidden="true">
          {days.map((d, i) => (
            <span key={i}>
              <i className={cls(d, i)} />
              <small>{d ? dayLetter(d.day) : ''}</small>
            </span>
          ))}
        </span>
      ) : (
        <span className="streak-bars" aria-hidden="true">
          {days.map((d, i) => (
            <i key={i} className={cls(d, i)} />
          ))}
        </span>
      )}
    </GlassCard>
  );
}

// ---- Siradaki: yapilmamis ilk aliskanlik ----
const NEXT_GUARD_MS = 600;
export function NextBlock({ habit, onTap, wide = true }) {
  // Isaretleyince kutuya hemen siradaki aliskanlik gelir; hizli ikinci dokunus onu da isaretlemesin
  const shown = useRef({ id: habit?.id, at: 0 });
  if (shown.current.id !== habit?.id) shown.current = { id: habit?.id, at: Date.now() };
  const tap = () => Date.now() - shown.current.at >= NEXT_GUARD_MS && onTap();
  if (!habit) {
    return (
      <GlassCard className={`blk blk-next ${wide ? '' : 'compact'}`}>
        <Label>Sıradaki</Label>
        <div className="next-title">Bugünkü alışkanlıkların tamam</div>
        <span className="blk-sub">Halkanı doldurdun. Yarın yeni bir gün.</span>
      </GlassCard>
    );
  }
  const counter = isCounter(habit);
  const value = habit.log?.value ?? 0;
  const amount = counter ? `${value} / ${habit.target} ${unitOf(habit)}` : null;
  return (
    <GlassCard className={`blk blk-next ${wide ? '' : 'compact'}`}>
      <Label right={wide ? amount : null}>Sıradaki</Label>
      <div className="next-title">
        <span className="ic-box" style={{ '--c': habit.color }}>
          <Sf name={ICONS[habit.icon] ?? 'checkmark'} size={wide ? 22 : 18} />
        </span>
        <span className="next-name">{habit.name}</span>
      </div>
      {!wide && amount && <span className="blk-sub">{amount}</span>}
      <button className="grad-btn" onClick={tap} aria-label={`${habit.name}, ${counter ? `${value} / ${habit.target}, ilerlet` : 'tamamla'}`}>
        {counter ? 'İlerlet' : 'Tamamla'}
      </button>
    </GlassCard>
  );
}

export const AVATAR_COLORS = ['#ffa057', '#22c38e', '#7c6cff', '#2fa8ff', '#ff6680', '#c47be0'];

// Fotografi yoksa (ya da inene kadar) renkli daire icinde bas harf
export function CircleAvatar({ m, color }) {
  const src = useAvatar(m.id, m.avatarKey);
  return <span style={{ background: color }}>{src ? <img src={src} alt="" /> : m.name.charAt(0).toLocaleUpperCase('tr-TR')}</span>;
}

// ---- Ortak proje: kullanicinin ekledigi tek proje; a yoksa liste henuz inmemistir ----
export function ProjectBlock({ a }) {
  if (!a) {
    return (
      <GlassCard className="blk">
        <Label>Ortak proje</Label>
        <span className="blk-sub">Yükleniyor…</span>
      </GlassCard>
    );
  }
  return (
    <GlassCard as={Link} to={`/arkadaslar/aktivite/${a.id}`} className="blk">
      <Label>Ortak proje</Label>
      <b className="project-name clamp-2">{a.title}</b>
      <div className="project-foot">
        <span className="blk-sub">{progressText(a.progress)}</span>
        {a.endsAt && (
          <span className="blk-sub">
            <CountdownText endsAt={a.endsAt} />
          </span>
        )}
      </div>
    </GlassCard>
  );
}

// ---- Bana verilen isler: projelerde bana atanan ya da ustlendigim isler. Dokununca projesi acilir. ----
const MY_TODOS_SHOWN = { wide: 4, small: 2 };
export function MyTodosBlock({ wide = true }) {
  const { data, error, reload } = useQuery('myTodos', activityApi.myTodos);
  // Telefonda uygulamaya donunce yenilenir (tek kisa sorgu); biten ya da yeni verilen is eski kalmasin
  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [reload]);
  const todos = data?.todos ?? [];
  const [all, setAll] = useState(false);
  const preview = wide ? MY_TODOS_SHOWN.wide : MY_TODOS_SHOWN.small;
  const shown = all ? todos : todos.slice(0, preview);
  return (
    <GlassCard className={`blk blk-todos ${wide ? '' : 'compact'}`}>
      <Label right={todos.length || null}>Bana verilen işler</Label>
      {!data && <span className="blk-sub">{error || 'Yükleniyor…'}</span>}
      {data && !todos.length && <span className="blk-sub">Şu an sana verilmiş bir iş yok.</span>}
      {shown.map((t) => (
        <Link key={t.id} to={`/arkadaslar/aktivite/${t.activityId}`} className="my-todo">
          <span>
            <b className="clamp-2">{t.text}</b>
            <span className="blk-sub">
              {t.project}
              {wide && t.endsOn && ` · ${endsLabel(t.endsOn, data.today)}`}
            </span>
          </span>
          {wide && <Sf name="chevron.right" size={14} stroke={2.2} />}
        </Link>
      ))}
      {todos.length > preview && (
        <button className="nav-btn" onClick={() => setAll((v) => !v)}>
          {all ? 'Daha az göster' : `+${todos.length - preview} iş daha`}
        </button>
      )}
    </GlassCard>
  );
}

// ---- Son 4 hafta: 14 x 2 isi haritasi ----
// Genisken 14 x 2, darken 7 x 4 (hucreler okunur boyda kalsin)
export function HeatmapBlock({ wide = true }) {
  const { data: chain } = useQuery('chain', progressApi.chain);
  const days = lastDays(chain, 28);
  const count = days.filter(filled).length;
  // Dolu hucre seri gunudur (en az bir aliskanlik); "halka doldu" yalnizca hepsi bitince denir (PRODUCT.md, UX-110)
  return (
    <GlassCard as={Link} to="/gelisim" className="blk" aria-label={`Son 4 hafta: 28 günün ${count} gününde en az bir alışkanlık yaptın`}>
      {wide ? (
        <Label right={`${count} / 28 gün`}>Son 4 hafta</Label>
      ) : (
        <span className="blk-col tight">
          <Label>Son 4 hafta</Label>
          <span className="blk-label strong">{count} / 28 gün</span>
        </span>
      )}
      <div className={`heat ${wide ? '' : 'narrow'}`} aria-hidden="true">
        {days.map((d, i) => (
          <i key={i} className={d?.status === 'full' ? 'full' : d?.status === 'mini' ? 'mini' : d?.status === 'today' ? 'today' : ''} />
        ))}
      </div>
    </GlassCard>
  );
}

// ---- Kisayol kutusu (Odak, Program): kucukken kutucuk, genisken satir ----
export function ShortcutBlock({ title, text, to, icon, color, wide }) {
  return (
    <GlassCard as={Link} to={to} className={`blk ${wide ? 'blk-row' : ''}`}>
      <span className="ic-box" style={{ '--c': color }}>
        <Sf name={icon} size={20} />
      </span>
      <span style={{ minWidth: 0 }}>
        <span className="blk-strong" style={{ display: 'block' }}>
          {title}
        </span>
        <span className="blk-sub clamp-2">{text}</span>
      </span>
    </GlassCard>
  );
}
