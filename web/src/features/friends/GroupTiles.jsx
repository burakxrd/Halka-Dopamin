import { Link } from 'react-router-dom';
import { GlassCard } from '../../ui/glass.jsx';
import { Sf } from '../../ui/sf.jsx';
import { wordsFor } from '../classes/groupTypes.js';
import { AVATAR_COLORS, CircleAvatar } from '../tabs/todayBlocks.jsx';

// Grup kutulari: Gruplar ekraninda ve Bugun'e eklenince ayni gorunur

export function FriendTile({ g }) {
  const others = g.members.filter((m) => !m.me);
  const text = g.pokes.length ? `${g.pokes.join(', ')} seni dürttü` : `${g.closedCount} / ${g.members.length} bugün halkasını doldurdu`;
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

export function ClassTile({ c }) {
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
