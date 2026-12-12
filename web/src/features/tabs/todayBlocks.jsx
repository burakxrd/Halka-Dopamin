import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { activityApi, circleApi, cravingApi, progressApi } from '../../core/api.js';
import { useQuery } from '../../core/useQuery.js';
import { GlassCard, ProgressRing } from '../../ui/glass.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ICONS, isCounter, isSuccess, unitOf } from '../habits/habitMeta.js';
import { NEWS_EVENT } from '../../core/events.js';
import { accusative } from '../friends/names.js';
import { useAvatar } from '../friends/useAvatar.js';
import { endsLabel, progressText } from '../workspace/activityMeta.js';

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

// ---- Gunun halkasi: tum aliskanliklarin ortalama ilerlemesi ----
export function RingBlock({ habits, wide }) {
  const value = habits.length ? habits.reduce((t, h) => t + progressOf(h), 0) / habits.length : 0;
  const left = habits.filter((h) => !isSuccess(h.log)).length;
  return (
    <GlassCard className={`blk blk-ring ${wide ? 'wide' : ''}`} aria-label={`Günün halkası yüzde ${pct(value)}, ${left} alışkanlık kaldı.`}>
      <ProgressRing value={value} size={84} stroke={11}>
        <span className="ring-pct">%{pct(value)}</span>
      </ProgressRing>
      <span className="blk-ring-txt">
        <span className="blk-sub">Günün halkası</span>
        <b>{!habits.length ? 'Alışkanlık ekle' : left ? `${left} alışkanlık kaldı` : 'Halka doldu'}</b>
      </span>
    </GlassCard>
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
const DAY_LETTERS = ['P', 'S', 'Ç', 'P', 'C', 'C', 'P']; // pazartesiden baslar
const dayLetter = (day) => DAY_LETTERS[(new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7];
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
          <span aria-hidden="true">🔥</span> {streak} gün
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
export function NextBlock({ habit, onTap, wide = true }) {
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
      <button className="grad-btn" onClick={onTap} aria-label={`${habit.name}, ${counter ? `${value} / ${habit.target}, ilerlet` : 'tamamla'}`}>
        {counter ? 'İlerlet' : 'Tamamla'}
      </button>
    </GlassCard>
  );
}

// ---- Durtu: bu hafta gecirilen durtuler ----
export function CravingBlock({ wide }) {
  const { data } = useQuery('cravingSummary', cravingApi.summary);
  const n = data?.weekPassed ?? 0;
  return (
    <GlassCard className={`blk ${wide ? 'blk-split' : ''}`}>
      <span className="blk-col">
        <Label>Dürtü</Label>
        <span className="blk-big">{n}</span>
        <span className="blk-sub">bu hafta geçirdin</span>
      </span>
      <Link to="/canim-cekiyor" className="glass-pill small-pill">
        Dürtü geldi
      </Link>
    </GlassCard>
  );
}

const AVATAR_COLORS = ['#ffa057', '#22c38e', '#7c6cff', '#2fa8ff', '#ff6680', '#c47be0'];

// Fotografi yoksa (ya da inene kadar) renkli daire icinde bas harf
function CircleAvatar({ m, color }) {
  const src = useAvatar(m.id, m.avatarKey);
  return <span style={{ background: color }}>{src ? <img src={src} alt="" /> : m.name.charAt(0).toLocaleUpperCase('tr-TR')}</span>;
}

// ---- Cember: arkadaslar, durtmeler, destek ----
export function FriendsBlock({ pokes, wide }) {
  const { data, reload } = useQuery('circle', circleApi.get);
  // Dürtü bildiriminde geri dürtülünce "✓ ... dürttün" hemen gorunsun
  useEffect(() => {
    window.addEventListener(NEWS_EVENT, reload);
    return () => window.removeEventListener(NEWS_EVENT, reload);
  }, [reload]);
  const c = data?.circle;
  const others = c?.members.filter((m) => !m.me) ?? [];
  const poked = others.filter((m) => m.pokedByMe).map((m) => m.name);
  const text = pokes.length
    ? `${pokes.join(', ')} seni dürttü`
    : !c
      ? 'Arkadaşlarını davet et'
      : c.supportReceived
        ? `${c.supportReceived} arkadaşın yanında 💛`
        : `${c.closedCount} / ${c.members.length} bugün halkasını kapattı`;
  return (
    <GlassCard as={Link} to="/arkadaslar" className={`blk ${wide ? 'blk-friends-wide' : ''}`} aria-label={`Çember: ${text}`}>
      <Label>Çember</Label>
      <div className="avatars-row" aria-hidden="true">
        {others.slice(0, 4).map((m, i) => (
          <CircleAvatar key={m.id} m={m} color={AVATAR_COLORS[i % AVATAR_COLORS.length]} />
        ))}
        {!others.length && (
          <span className="empty">
            <Sf name="plus" size={18} stroke={2.4} />
          </span>
        )}
      </div>
      <span className="blk-strong">{text}</span>
      {poked.length > 0 && (
        <span className="poked-pill">
          <Sf name="checkmark" size={13} stroke={3} />
          {poked.length === 1 ? accusative(poked[0]) : `${poked.length} kişiyi`} dürttün
        </span>
      )}
    </GlassCard>
  );
}

// ---- Ortak proje: grubun acik projeleri (en fazla 3), her satir kendi sayfasini acar ----
export function ProjectsBlock({ wide }) {
  const { data, error } = useQuery('activities', activityApi.list);
  const { data: circle } = useQuery('circle', circleApi.get);
  const open = data?.activities.filter((a) => a.status === 'active') ?? [];
  if (!open.length) {
    const noCircle = circle && !circle.circle;
    const text = noCircle ? 'Önce arkadaşlarınla bir grup kur' : data ? 'Arkadaşlarınla bir proje başlat' : error || 'Yükleniyor…';
    return (
      <GlassCard as={Link} to="/arkadaslar" className="blk blk-projects">
        <Label>Ortak proje</Label>
        <span className="blk-strong">{text}</span>
      </GlassCard>
    );
  }
  return (
    <GlassCard className="blk blk-projects">
      <Label>{open.length > 1 ? 'Ortak projeler' : 'Ortak proje'}</Label>
      {open.map((a) => {
        const ends = endsLabel(a.endsOn);
        return (
          <Link key={a.id} to={`/arkadaslar/aktivite/${a.id}`} className="project-row">
            <b className="clamp-2">{a.title}</b>
            {a.progress.percent != null && (
              <div className="progress" aria-hidden="true">
                <div style={{ width: `${a.progress.percent}%` }} />
              </div>
            )}
            <span className="blk-sub">
              {progressText(a.progress)}
              {wide && ends && ` · ${ends}`}
            </span>
          </Link>
        );
      })}
    </GlassCard>
  );
}

// ---- Son 4 hafta: 14 x 2 isi haritasi ----
// Genisken 14 x 2, darken 7 x 4 (hucreler okunur boyda kalsin)
export function HeatmapBlock({ wide = true }) {
  const { data: chain } = useQuery('chain', progressApi.chain);
  const days = lastDays(chain, 28);
  const count = days.filter(filled).length;
  return (
    <GlassCard as={Link} to="/gelisim" className="blk" aria-label={`Son 4 hafta: 28 günün ${count} gününde halka doldu`}>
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
