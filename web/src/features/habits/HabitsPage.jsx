import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { BackLink, Screen, Sheet, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { HABIT_LIMIT, ICONS, listSubtitle } from './habitMeta.js';

function Section({ title, list, editing, onPick }) {
  if (!list.length) return null;
  return (
    <>
      <div className="section-label">{title}</div>
      <div className="list-card">
        {list.map((h) => (
          <div key={h.id} className="list-row" style={{ cursor: 'default' }}>
            {editing && (
              <button className="minus-btn" aria-haspopup="dialog" aria-label={`${h.name}: arşivle ya da sil`} onClick={() => onPick(h)}>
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

// Tum aliskanliklar: yapmak / birakmak istediklerim
export default function HabitsPage() {
  const [data, setData] = useState(null);
  const [archivedCount, setArchivedCount] = useState(0);
  const [editing, setEditing] = useState(false);
  // "−" ile secilen aliskanlik: once arsivle / sil secilir, silmede ikinci adimda onay istenir
  const [pick, setPick] = useState(null);
  const [toast, toastView] = useToast({ low: true });

  const load = useCallback(() => {
    habitApi.list().then((d) => setData(d.habits)).catch(() => setData([]));
    habitApi.archived().then((a) => setArchivedCount(a.length)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const archive = async (h) => {
    setPick(null);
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

  const remove = async (h) => {
    setPick(null);
    try {
      await habitApi.remove(h.id);
      load();
      toast(`${h.name} kalıcı olarak silindi`);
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
      {data && (
        <div className="sub" style={{ marginTop: -8 }}>
          {list.length} / {HABIT_LIMIT} alışkanlık
        </div>
      )}

      {data && !list.length && (
        <div className="card empty">
          <div style={{ fontSize: 17, fontWeight: 600 }}>Henüz alışkanlık yok</div>
          <div className="sub">Aşağıdan ilk alışkanlığını ekle.</div>
        </div>
      )}
      <Section title="YAPMAK İSTEDİKLERİM" list={list.filter((h) => h.kind === 'build')} editing={editing} onPick={(h) => setPick({ habit: h, step: 'choose' })} />
      <Section title="BIRAKMAK İSTEDİKLERİM" list={list.filter((h) => h.kind === 'quit')} editing={editing} onPick={(h) => setPick({ habit: h, step: 'choose' })} />

      {list.length >= HABIT_LIMIT ? (
        <div className="card sub" style={{ fontSize: 15, marginTop: 6 }}>
          En fazla {HABIT_LIMIT} alışkanlık takip edebilirsin. Yenisini eklemek için birini arşivle ya da sil; az ama düzenli alışkanlık daha kalıcı olur.
        </div>
      ) : (
        <Link to="/aliskanlik/yeni" className="row-card" style={{ color: 'var(--acc)', fontSize: 17, marginTop: 6 }}>
          <Sf name="plus" size={18} stroke={2.2} />
          Yeni Alışkanlık
        </Link>
      )}
      <Link to="/aliskanliklar/arsiv" className="row-card" style={{ justifyContent: 'space-between', fontSize: 17 }}>
        <span>Arşiv</span>
        <span className="sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {archivedCount}
          <Sf name="chevron.right" size={16} stroke={2.2} />
        </span>
      </Link>
      <div className="small" style={{ padding: '0 4px' }}>
        Arşivlenen alışkanlıklar silinmez; istediğin zaman geri getirebilirsin. Kalıcı olarak silmek için “Düzenle”den “−” düğmesine dokun.
      </div>

      {pick?.step === 'choose' && (
        <Sheet title={pick.habit.name} action="Vazgeç" onClose={() => setPick(null)}>
          <div className="sub">Ara vermek istiyorsan arşivle; geçmişi durur, sonra geri getirebilirsin. Hiç istemiyorsan kalıcı olarak sil.</div>
          <button className="btn btn-soft" onClick={() => archive(pick.habit)}>
            Arşivle
          </button>
          <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} onClick={() => setPick({ ...pick, step: 'delete' })}>
            Kalıcı Olarak Sil
          </button>
        </Sheet>
      )}
      {pick?.step === 'delete' && (
        <Sheet title="Kalıcı olarak silinsin mi?" action="Vazgeç" onClose={() => setPick(null)}>
          <div className="sub">“{pick.habit.name}” ve tüm geçmişi silinir; Gelişim’den de kalkar. Bu geri alınamaz.</div>
          <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} onClick={() => remove(pick.habit)}>
            Kalıcı Olarak Sil
          </button>
        </Sheet>
      )}
      {toastView}
    </Screen>
  );
}
