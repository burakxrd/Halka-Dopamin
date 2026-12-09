import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { circleApi, cravingApi, progressApi } from '../../core/api.js';
import { useQuery } from '../../core/useQuery.js';
import { GlassCard, ProgressRing } from '../../ui/glass.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ICONS, isCounter, isSuccess, unitOf } from '../habits/habitMeta.js';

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
    <GlassCard
      as={Link}
      to="/gelisim"
      className={`blk blk-ring ${wide ? 'wide' : ''}`}
      aria-label={`Günün halkası yüzde ${pct(value)}, ${left} alışkanlık kaldı. Gelişimi aç.`}
    >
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
export function StreakBlock({ streak }) {
  const { data: chain } = useQuery('chain', progressApi.chain);
  const days = lastDays(chain, 7);
  const longest = Math.max(chain?.longest ?? 0, streak);
  return (
    <GlassCard as={Link} to="/gelisim" className="blk" aria-label={`Seri ${streak} gün. En uzun ${longest} gün.`}>
      <Label>Seri</Label>
      <div className="blk-big">
        <span aria-hidden="true">🔥</span> {streak} gün
      </div>
      <div className="streak-bars" aria-hidden="true">
        {days.map((d, i) => (
          <i key={i} className={filled(d) ? (i === days.length - 1 ? 'on now' : 'on') : ''} />
        ))}
      </div>
      <span className="blk-sub">En uzun: {longest} gün</span>
    </GlassCard>
  );
}

// ---- Siradaki: yapilmamis ilk aliskanlik ----
export function NextBlock({ habit, onTap }) {
  if (!habit) {
    return (
      <GlassCard className="blk blk-next">
        <Label>Sıradaki</Label>
        <div className="next-title">Bugünkü alışkanlıkların tamam</div>
        <span className="blk-sub">Halkanı doldurdun. Yarın yeni bir gün.</span>
      </GlassCard>
    );
  }
  const counter = isCounter(habit);
  const value = habit.log?.value ?? 0;
  return (
    <GlassCard className="blk blk-next">
      <Label right={counter ? `${value} / ${habit.target} ${unitOf(habit)}` : null}>Sıradaki</Label>
      <div className="next-title">
        <span className="ic-box" style={{ '--c': habit.color }}>
          <Sf name={ICONS[habit.icon] ?? 'checkmark'} size={22} />
        </span>
        <span className="next-name">{habit.name}</span>
      </div>
      <button className="grad-btn" onClick={onTap} aria-label={`${habit.name}, ${counter ? `${value} / ${habit.target}, ilerlet` : 'tamamla'}`}>
        {counter ? 'İlerlet' : 'Tamamla'}
      </button>
    </GlassCard>
  );
}

// ---- Durtu: bu hafta gecirilen durtuler ----
export function CravingBlock() {
  const { data } = useQuery('cravingSummary', cravingApi.summary);
  const n = data?.weekPassed ?? 0;
  return (
    <GlassCard className="blk">
      <Label>Dürtü</Label>
      <div className="blk-big">{n}</div>
      <span className="blk-sub">bu hafta geçirdin</span>
      <Link to="/canim-cekiyor" className="glass-pill small-pill">
        Dürtü geldi
      </Link>
    </GlassCard>
  );
}

const AVATAR_COLORS = ['#ffa057', '#22c38e', '#7c6cff', '#2fa8ff', '#ff6680', '#c47be0'];

// ---- Cember: arkadaslar, durtmeler, destek ----
export function FriendsBlock({ pokes }) {
  const { data } = useQuery('circle', circleApi.get);
  const c = data?.circle;
  const others = c?.members.filter((m) => !m.me) ?? [];
  const text = pokes.length
    ? `${pokes.join(', ')} seni dürttü`
    : !c
      ? 'Arkadaşlarını davet et'
      : c.supportReceived
        ? `${c.supportReceived} arkadaşın yanında 💛`
        : `${c.closedCount} / ${c.members.length} bugün halkasını kapattı`;
  return (
    <GlassCard as={Link} to="/arkadaslar" className="blk" aria-label={`Çember: ${text}`}>
      <Label>Çember</Label>
      <div className="avatars-row" aria-hidden="true">
        {others.slice(0, 4).map((m, i) => (
          <span key={m.id} style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }}>
            {m.name.charAt(0).toLocaleUpperCase('tr-TR')}
          </span>
        ))}
        {!others.length && (
          <span className="empty">
            <Sf name="plus" size={18} stroke={2.4} />
          </span>
        )}
      </div>
      <span className="blk-strong">{text}</span>
    </GlassCard>
  );
}

// ---- Nefes: dokununca 8 saniyede buyuyup kuculen daire ----
const BREATH_MS = 8000;
export function BreathBlock({ wide }) {
  const [phase, setPhase] = useState(null); // null | 'in' | 'out'
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const start = () => {
    if (phase) return;
    setPhase('in');
    timers.current = [setTimeout(() => setPhase('out'), BREATH_MS / 2), setTimeout(() => setPhase(null), BREATH_MS)];
  };
  return (
    <GlassCard as="button" className={`blk blk-breath ${wide ? 'wide' : ''}`} onClick={start} aria-label="Nefes egzersizi: 4 saniye al, 4 saniye ver">
      <Label>Nefes</Label>
      <span className={`breath-dot ${phase ? 'go' : ''}`} aria-hidden="true" />
      <span className="blk-strong" aria-live="polite">
        {phase === 'in' ? 'Nefes al' : phase === 'out' ? 'Nefes ver' : 'Dokun, nefes al'}
      </span>
    </GlassCard>
  );
}

// ---- Son 4 hafta: 14 x 2 isi haritasi ----
export function HeatmapBlock() {
  const { data: chain } = useQuery('chain', progressApi.chain);
  const days = lastDays(chain, 28);
  const count = days.filter(filled).length;
  return (
    <GlassCard as={Link} to="/gelisim" className="blk" aria-label={`Son 4 hafta: 28 günün ${count} gününde halka doldu`}>
      <Label right={`${count} / 28 gün`}>Son 4 hafta</Label>
      <div className="heat" aria-hidden="true">
        {days.map((d, i) => (
          <i key={i} className={d?.status === 'full' ? 'full' : d?.status === 'mini' ? 'mini' : d?.status === 'today' ? 'today' : ''} />
        ))}
      </div>
    </GlassCard>
  );
}

// Kendi cumlelerimiz (alinti degil); gun sirasina gore donar
const QUOTES = [
  'Küçük adımlar birikir. Bugün bir tane at.',
  'Mükemmel gün yok; yapılmış gün var.',
  'Telefonu bırakınca zaman geri gelir.',
  'Dün kaçırdıysan bugün yeniden başla.',
  'Bir dakikalık kolay hali de sayılır.',
  'Alışkanlık, aynı küçük şeyi tekrar seçmektir.',
  'Sıkılmak, beynin dinlenmesidir. İzin ver.',
  'Bugün kendine verdiğin sözü tut.',
  'Az ama her gün, çok ama bir kez’den iyidir.',
  'Dürtü dalga gibidir: yükselir ve geçer.',
  'Odaklandığın şey büyür.',
  'Kendine nazik ol; yarın yine buradayız.',
  'Başlamak için hazır hissetmeyi bekleme.',
  'Bir nefes al. Sonra devam et.',
];
export function QuoteBlock({ day }) {
  const n = Math.floor(Date.parse(`${day}T12:00:00Z`) / 86_400_000);
  return (
    <GlassCard className="blk blk-quote">
      <Label>Günün sözü</Label>
      <p className="quote">“{QUOTES[((n % QUOTES.length) + QUOTES.length) % QUOTES.length]}”</p>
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
