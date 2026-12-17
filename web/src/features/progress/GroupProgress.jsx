import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { activityApi } from '../../core/api.js';
import { useQuery } from '../../core/useQuery.js';
import { Skeleton } from '../../ui/components.jsx';
import { AVATAR_COLORS, CircleAvatar } from '../tabs/todayBlocks.jsx';

const COLORED = 5; // en cok kullanilan bu kadar baslik kendi rengini alir, kalani "Diğer"
const PAGE = 8;
const WHEN = { week: 'Bu hafta', month: 'Bu ay', year: 'Bu yıl' };
const PART = { week: 'Bu haftaki payı', month: 'Bu ayki payı', year: 'Bu yılki payı' };
// Tarih sunucudan YYYY-MM-DD gelir; cihazin saat dilimi gunu kaydirmasin
const longDate = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const countText = (m) => (m.count ? `${m.count} paylaşım${m.done ? ` · ${m.done} iş` : ''}` : 'paylaşım yok');

function MemberRow({ m, period, total, avatarColor, max, colorOf, legend, open, onToggle }) {
  // Cubugun parcalari aciklamadaki sirayla: ayni renk her uyede ayni yerde
  const parts = legend
    .map((l) => ({ ...l, count: m.topics.reduce((n, t) => n + (colorOf(t.name) === l.color ? t.count : 0), 0) }))
    .filter((p) => p.count);
  return (
    <div>
      <button className="contrib-row" aria-expanded={open} onClick={onToggle}>
        <span className="avatar-dot" aria-hidden="true">
          <CircleAvatar m={m} color={avatarColor} />
        </span>
        <span className="contrib-main">
          <span className="contrib-head">
            <b>
              {m.name}
              {m.me && ' (sen)'}
              {m.left && ' (ayrıldı)'}
            </b>
            <span>{countText(m)}</span>
          </span>
          {m.count > 0 && (
            <span className="contrib-bar" style={{ width: `${(m.count / max) * 100}%` }} aria-hidden="true">
              {parts.map((p) => (
                <i key={p.color} title={`${p.label}: ${p.count}`} style={{ flex: p.count, background: p.color }} />
              ))}
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className="contrib-detail">
          {m.joined && (
            <span>
              <em className="sub">Gruba katıldı</em>
              <b>{longDate(m.joined)}</b>
            </span>
          )}
          {m.left && (
            <span>
              <em className="sub">Gruptan ayrıldı</em>
              <b>{m.leftOn ? longDate(m.leftOn) : 'Tarih bilinmiyor'}</b>
            </span>
          )}
          <span>
            <em className="sub">{PART[period]}</em>
            <span className="small">
              {m.count} / {total} paylaşım
            </span>
            <b>%{m.sharePct}</b>
          </span>
          <span>
            <em className="sub">Etkin olduğu günler</em>
            <span className="small">
              {m.days} / {m.possibleDays} gün
            </span>
            <b>%{m.activePct}</b>
          </span>
          {m.count > 0 && <span className="small">Neye katkı sağladı</span>}
          {m.topics.map((t) => (
            <span key={t.name ?? ''}>
              <i className="contrib-dot" style={{ background: colorOf(t.name) }} />
              <em>{t.name ?? 'Başlıksız'}</em>
              <b>{t.count}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Ortak projede kim, hangi basliga kac paylasim yapti. Donem ustteki Hafta / Ay / Yil seciminden gelir.
export default function GroupProgress({ period }) {
  const [project, setProject] = useState(null); // null: en son paylasim yapilan proje (sunucu secer)
  const { data, error, reload } = useQuery(`contributions:${period}:${project ?? ''}`, () => activityApi.contributions(period, project));
  const [open, setOpen] = useState(null);
  const [shown, setShown] = useState(PAGE);
  const current = data?.projectId;
  useEffect(() => {
    setOpen(null);
    setShown(PAGE);
  }, [period, current]);

  const title = <h2 className="h2">Grup gelişimi</h2>;
  if (!data) {
    return (
      <>
        {title}
        {!error ? (
          <div role="status" aria-label="Grup gelişimi yükleniyor" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Skeleton height={140} />
            <Skeleton height={72} count={2} />
          </div>
        ) : (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="sub">{error}</span>
          {error && (
            <button className="nav-btn" style={{ alignSelf: 'flex-start', fontSize: 'var(--fs-16)' }} onClick={() => (project ? setProject(null) : reload())}>
              Tekrar dene
            </button>
          )}
        </div>
        )}
      </>
    );
  }
  if (!data.projects.length) {
    return (
      <>
        {title}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="sub">Grubunla ortak bir proje açtığında kimin neye katkı sağladığını burada göreceksin.</span>
          <Link to="/arkadaslar" className="link" style={{ fontSize: 'var(--fs-16)', minHeight: 36, display: 'flex', alignItems: 'center' }}>
            Gruplarına git
          </Link>
        </div>
      </>
    );
  }

  const colored = data.topics.slice(0, COLORED);
  // Hic baslik kullanilmadiysa tek renk yeter; gri "Diğer" anlamsiz kalirdi
  const rest = colored.length ? 'var(--c0)' : 'var(--c1)';
  const colorOf = (name) => (colored.includes(name) ? `var(--c${colored.indexOf(name) + 1})` : rest);
  const used = new Set(data.members.flatMap((m) => m.topics.map((t) => colorOf(t.name))));
  const legend = [
    ...colored.map((name) => ({ label: name, color: colorOf(name) })),
    { label: data.topics.length > COLORED ? 'Diğer' : 'Başlıksız', color: rest },
  ].filter((l) => used.has(l.color));
  const max = Math.max(1, ...data.members.map((m) => m.count));
  // Avatar rengi siraya degil kisiye bagli: donem degisince ayni kalsin
  const ids = data.members.map((m) => m.id).sort();
  const selected = data.projects.find((p) => p.id === current);

  return (
    <>
      {title}
      <div className="card contrib">
        {data.projects.length > 1 ? (
          <select className="contrib-select" aria-label="Proje seç" value={current} onChange={(e) => setProject(e.target.value)}>
            {data.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
                {p.group && ` · ${p.group}`}
              </option>
            ))}
          </select>
        ) : (
          <b style={{ overflowWrap: 'anywhere' }}>{selected.title}</b>
        )}
        {error && <span className="small">Güncellenemedi: {error}</span>}
        {data.total ? (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 'var(--fs-36)', fontWeight: 800, letterSpacing: -1, lineHeight: 1 }}>{data.total}</span>
            <span className="sub">paylaşım · {WHEN[period].toLocaleLowerCase('tr-TR')}</span>
          </div>
        ) : (
          <span className="sub">{WHEN[period]} bu projede henüz paylaşım yok.</span>
        )}
        {data.members.length > 0 && (
          <>
            <div className="small">Katılma tarihini, etkinliğini ve neye katkı sağladığını görmek için üyeye dokun.</div>
            <div>
              {data.members.slice(0, shown).map((m) => (
                <MemberRow
                  key={m.id}
                  m={m}
                  period={period}
                  total={data.total}
                  avatarColor={AVATAR_COLORS[ids.indexOf(m.id) % AVATAR_COLORS.length]}
                  max={max}
                  colorOf={colorOf}
                  legend={legend}
                  open={open === m.id}
                  onToggle={() => setOpen(open === m.id ? null : m.id)}
                />
              ))}
            </div>
            {data.members.length > shown && (
              <button className="nav-btn" style={{ alignSelf: 'flex-start', fontSize: 'var(--fs-16)' }} onClick={() => setShown((n) => n + PAGE * 2)}>
                Daha fazla göster ({data.members.length - shown})
              </button>
            )}
            {legend.length > 1 && (
              <div className="contrib-legend">
                {legend.map((l) => (
                  <span key={l.color}>
                    <i className="contrib-dot" style={{ background: l.color }} />
                    {l.label}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
        <Link to={`/arkadaslar/aktivite/${current}`} className="link" style={{ fontSize: 'var(--fs-16)', minHeight: 36, display: 'flex', alignItems: 'center' }}>
          Projeyi aç
        </Link>
      </div>
    </>
  );
}
