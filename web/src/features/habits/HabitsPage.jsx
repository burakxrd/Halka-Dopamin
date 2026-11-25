import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { BackLink, Screen, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ICONS, listSubtitle } from './habitMeta.js';

function Section({ title, list, editing, onArchive }) {
  if (!list.length) return null;
  return (
    <>
      <div className="section-label">{title}</div>
      <div className="list-card">
        {list.map((h) => (
          <div key={h.id} className="list-row" style={{ cursor: 'default' }}>
            {editing && (
              <button className="minus-btn" aria-label={`${h.name} arşivle`} onClick={() => onArchive(h)}>
                −
              </button>
            )}
            <span className="row-icon" style={{ background: h.color }}>
              <Sf name={ICONS[h.icon]} size={17} />
            </span>
            <Link to={`/aliskanlik/${h.id}`} style={{ flex: 1, minWidth: 0, padding: '8px 0' }}>
              <div>{h.name}</div>
              <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {listSubtitle(h)}
              </div>
            </Link>
            <span style={{ color: 'var(--sub2)', display: 'flex' }}>
              <Sf name={editing ? 'line.2.horizontal' : 'chevron.right'} size={16} stroke={2.2} />
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

// Tum aliskanliklar: kazanmak / birakmak istediklerim
export default function HabitsPage() {
  const [data, setData] = useState(null);
  const [archivedCount, setArchivedCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [toast, toastView] = useToast({ low: true });

  const load = useCallback(() => {
    habitApi.list().then((d) => setData(d.habits)).catch(() => setData([]));
    habitApi.archived().then((a) => setArchivedCount(a.length)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const archive = async (h) => {
    try {
      await habitApi.archive(h.id);
      load();
      toast(`${h.name} arşivlendi`, async () => {
        await habitApi.restore(h.id);
        load();
      });
    } catch (e) {
      toast(e.message);
    }
  };

  const list = data ?? [];
  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to="/">Bugün</BackLink>
        <button className="nav-btn" style={{ fontWeight: editing ? 600 : 400 }} onClick={() => setEditing(!editing)}>
          {editing ? 'Bitti' : 'Düzenle'}
        </button>
      </div>
      <h1 className="h1">Alışkanlıklar</h1>

      {data && !list.length && (
        <div className="card empty">
          <div style={{ fontSize: 17, fontWeight: 600 }}>Henüz alışkanlık yok</div>
          <div className="sub">Küçük bir adımla başla.</div>
        </div>
      )}
      <Section title="KAZANMAK İSTEDİKLERİM" list={list.filter((h) => h.kind === 'build')} editing={editing} onArchive={archive} />
      <Section title="BIRAKMAK İSTEDİKLERİM" list={list.filter((h) => h.kind === 'quit')} editing={editing} onArchive={archive} />

      <Link to="/aliskanlik/yeni" className="row-card" style={{ color: 'var(--acc)', fontSize: 17, marginTop: 6 }}>
        <Sf name="plus" size={18} stroke={2.2} />
        Yeni Alışkanlık
      </Link>
      <Link to="/aliskanliklar/arsiv" className="row-card" style={{ justifyContent: 'space-between', fontSize: 17 }}>
        <span>Arşiv</span>
        <span className="sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {archivedCount}
          <Sf name="chevron.right" size={16} stroke={2.2} />
        </span>
      </Link>
      <div className="small" style={{ padding: '0 4px' }}>
        Arşivlenen alışkanlıklar silinmez; geçmişleri Gelişim’de kalır, istediğinde geri getirebilirsin.
      </div>
      {toastView}
    </Screen>
  );
}
