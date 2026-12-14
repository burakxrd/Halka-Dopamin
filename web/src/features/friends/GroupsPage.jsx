import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { circleApi, classApi } from '../../core/api.js';
import { usePoll } from '../../core/usePoll.js';
import { useQuery } from '../../core/useQuery.js';
import { Alert, Screen, Skeleton } from '../../ui/components.jsx';
import { GlassCard } from '../../ui/glass.jsx';
import { Sf } from '../../ui/sf.jsx';
import { wordsFor } from '../classes/groupTypes.js';
import PageHeader from '../tabs/PageHeader.jsx';
import { AVATAR_COLORS, CircleAvatar } from '../tabs/todayBlocks.jsx';
import AddGroupSheet from './AddGroupSheet.jsx';

// Gruplar sekmesi: arkadas gruplari ve digerleri (sinif, ekip, kurs, topluluk) Bugun'deki gibi kutularda.
// Kutuya dokununca o grubun sayfasi acilir; sondaki bos kutu yeni grup ekler.
export default function GroupsPage() {
  const circles = useQuery('groups', circleApi.groups);
  const classes = useQuery('classes', classApi.list);
  const [adding, setAdding] = useState(false);
  // 60 sn: iki istek; en fazla 5 arkadas grubu ve 20 diger grup, grup basina sorgu yok.
  // Ilk istegi useQuery atar; usePoll'un acilistaki cagrisi atlanir.
  const opened = useRef(false);
  const { reload: reloadCircles } = circles;
  const { reload: reloadClasses } = classes;
  const refresh = useCallback(() => {
    if (opened.current) {
      reloadCircles();
      reloadClasses();
    }
    opened.current = true;
  }, [reloadCircles, reloadClasses]);
  usePoll(refresh, 60_000);

  const error = circles.error || classes.error;
  const ready = circles.data && classes.data;

  return (
    <Screen className="with-tabs">
      <PageHeader title="Gruplar" />
      <Alert>{error}</Alert>
      {!ready && !error && <Skeleton height={156} count={2} />}
      {(ready || error) && (
        <div className="today-grid">
          {circles.data?.groups.map((g) => (
            <FriendTile key={g.id} g={g} />
          ))}
          {classes.data?.classes.map((c) => (
            <ClassTile key={c.id} c={c} />
          ))}
          {ready && (
            <GlassCard as="button" type="button" className="blk group-tile add" onClick={() => setAdding(true)}>
              <span className="plus" aria-hidden="true">
                <Sf name="plus" size={22} stroke={2.4} />
              </span>
              <b>Grup ekle</b>
            </GlassCard>
          )}
        </div>
      )}
      {ready && circles.data.groups.length + classes.data.classes.length === 0 && (
        <div className="sub" style={{ fontSize: 15 }}>
          Arkadaşlarınla bir grup kur: birbirinizin gününü görün, dürtün, birlikte proje yapın ve oyun oynayın.
        </div>
      )}
      {adding && <AddGroupSheet circles={circles.data} classes={classes.data} onPackage={classes.reload} onClose={() => setAdding(false)} />}
    </Screen>
  );
}

function FriendTile({ g }) {
  const others = g.members.filter((m) => !m.me);
  const text = g.pokes.length ? `${g.pokes.join(', ')} seni dürttü` : `${g.closedCount} / ${g.members.length} bugün halkasını kapattı`;
  return (
    <GlassCard as={Link} to={`/arkadaslar/grup/${g.id}`} className="blk group-tile">
      <span className="blk-label">Arkadaş grubu</span>
      <span className="avatars-row" aria-hidden="true">
        {others.slice(0, 4).map((m, i) => (
          <CircleAvatar key={m.id} m={m} color={AVATAR_COLORS[i % AVATAR_COLORS.length]} />
        ))}
        {!others.length && (
          <span className="empty">
            <Sf name="plus" size={18} stroke={2.4} />
          </span>
        )}
      </span>
      <span className="project-foot">
        {g.name && <b className="project-name clamp-2">{g.name}</b>}
        <span className="blk-sub">{others.length ? text : 'Arkadaşlarını davet et'}</span>
      </span>
    </GlassCard>
  );
}

function ClassTile({ c }) {
  const w = wordsFor(c.type);
  return (
    <GlassCard as={Link} to={`/siniflar/${c.id}`} className="blk group-tile">
      <span className="blk-label">{w.label}</span>
      <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)', width: 34, height: 34 }} aria-hidden="true">
        <Sf name={w.icon} size={18} stroke={2} />
      </span>
      <span className="project-foot">
        <b className="project-name clamp-2">{c.name}</b>
        <span className="blk-sub">
          {c.role === 'teacher' ? `${c.students} üye` : w.member}
          {c.locked && ' · Salt okunur'}
        </span>
      </span>
    </GlassCard>
  );
}
