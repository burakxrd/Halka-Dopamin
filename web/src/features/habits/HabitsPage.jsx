import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { Alert, BackLink, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { BulkDeleteSheet, SelectAllRow, SelectBar, SelectDot, useSelection } from './BulkSelect.jsx';
import { HABIT_LIMIT, ICONS, listSubtitle } from './habitMeta.js';
import { useDragSort } from './useDragSort.js';
import { moveHabit, useHabitOrder } from './useHabitOrder.js';

// Duzenlemede satirin solundaki tutma yeri: basili tutup suruklenir, klavyede yukari/asagi oklariyla tasinir
function DragHandle({ name, above, below, onPointerDown, onMove }) {
  const key = (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const target = e.key === 'ArrowUp' ? above : below;
    if (!target) return;
    const el = e.currentTarget;
    onMove(target.id);
    requestAnimationFrame(() => el.focus()); // satir yer degistirince odak kaybolmasin
  };
  return (
    <button className="drag-handle" aria-label={`${name}: sırasını değiştir, yukarı ve aşağı ok tuşlarıyla taşı`} onPointerDown={onPointerDown} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}>
      <Sf name="line.3.horizontal" size={20} stroke={2} />
    </button>
  );
}

function Section({ title, list, editing, sel, onMove }) {
  const drag = useDragSort(onMove);
  if (!list.length) return null;
  return (
    <>
      <div className="section-label">{title}</div>
      <div className="list-card">
        {list.map((h, i) => (
          <div key={h.id} data-sort={h.id} className="list-row" style={{ cursor: 'default' }}>
            {editing && list.length > 1 && (
              <DragHandle
                name={h.name}
                above={list[i - 1]}
                below={list[i + 1]}
                onMove={(to) => onMove(h.id, to)}
                onPointerDown={(e) => drag(e, h.id, list.map((x) => x.id))}
              />
            )}
            {editing && <SelectDot on={sel.has(h.id)} label={`${h.name} seç`} onToggle={() => sel.toggle(h.id)} />}
            <span className="row-icon" style={{ background: h.color }}>
              <Sf name={ICONS[h.icon]} size={17} />
            </span>
            {editing ? (
              // Duzenlemede satira dokunmak secer; ayrinti sayfasina gitmez
              <button className="archive-item" style={{ display: 'block', padding: '8px 0' }} onClick={() => sel.toggle(h.id)}>
                <div>{h.name}</div>
                <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {listSubtitle(h)}
                </div>
              </button>
            ) : (
              <Link to={`/aliskanlik/${h.id}`} style={{ flex: 1, minWidth: 0, padding: '8px 0' }}>
                <div>{h.name}</div>
                <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {listSubtitle(h)}
                </div>
              </Link>
            )}
            {!editing && (
              <span style={{ color: 'var(--sub2)', display: 'flex' }}>
                <Sf name="chevron.right" size={16} stroke={2.2} />
              </span>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

// Duzenlemede gorunur: bos kategoriler de burada, yoksa silinecek yerleri olmaz
function Categories({ list, habits, onRemove }) {
  if (!list.length) return null;
  return (
    <>
      <div className="section-label">KATEGORİLER</div>
      <div className="list-card">
        {list.map((c) => {
          const n = habits.filter((h) => h.categoryId === c.id).length;
          return (
            <div key={c.id} className="list-row" style={{ cursor: 'default' }}>
              <span style={{ flex: 1, minWidth: 0, padding: '8px 0', overflowWrap: 'anywhere' }}>
                {c.name}
                <span className="small" style={{ display: 'block' }}>{n ? `${n} alışkanlık` : 'Boş'}</span>
              </span>
              <button className="nav-btn" style={{ color: 'var(--red)', minHeight: 44 }} aria-label={`${c.name} kategorisini sil`} aria-haspopup="dialog" onClick={() => onRemove({ ...c, n })}>
                Sil
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

// Tum aliskanliklar: yapmak / birakmak istediklerim
export default function HabitsPage() {
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [removeCat, setRemoveCat] = useState(null); // silme onayi bekleyen kategori
  const [archivedCount, setArchivedCount] = useState(0);
  const [editing, setEditing] = useState(false);
  // Duzenlemede secilen aliskanliklar topluca arsivlenir ya da (onayla) kalici silinir
  const sel = useSelection();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, toastView] = useToast();

  const [error, setError] = useState('');
  const load = useCallback(() => {
    habitApi
      .list()
      .then((d) => {
        setError('');
        setData(d.habits);
        setCategories(d.categories);
      })
      .catch((e) => setError(e.message)); // bos liste gibi gorunmesin
    habitApi.archived().then((a) => setArchivedCount(a.length)).catch(() => setArchivedCount('—')); // yalnizca sayi
  }, []);
  useEffect(load, [load]);

  const finishEdit = () => {
    sel.clear();
    setEditing(false);
  };

  // Aktif aliskanlik en fazla HABIT_LIMIT tane; tek tek arsivlemek yeterli (oran siniri 120/saat)
  const archiveSelected = async (chosen) => {
    setBusy(true);
    const results = await Promise.allSettled(chosen.map((h) => habitApi.archive(h.id)));
    setBusy(false);
    const done = chosen.filter((_, i) => results[i].status === 'fulfilled');
    const failed = results.find((r) => r.status === 'rejected');
    finishEdit();
    load();
    if (failed) toast(`${done.length} / ${chosen.length} arşivlendi: ${failed.reason.message}`);
    else
      toast(`${done.length} alışkanlık arşivlendi`, async () => {
        // Biri basarisiz olsa da digerleri geri gelir; listeyi her durumda yenile
        const undo = await Promise.allSettled(done.map((h) => habitApi.restore(h.id)));
        load();
        const miss = undo.filter((r) => r.status === 'rejected').length;
        if (miss) toast(`${miss} alışkanlık geri alınamadı. Arşivden geri getirebilirsin.`);
      });
  };

  const removeSelected = async (chosen) => {
    setBusy(true);
    try {
      const r = await habitApi.removeMany(chosen.map((h) => h.id));
      setConfirmDelete(false);
      finishEdit();
      load();
      toast(`${r.removed} alışkanlık kalıcı olarak silindi`);
    } catch (e) {
      setConfirmDelete(false);
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const removeCategory = async () => {
    setBusy(true);
    try {
      await habitApi.removeCategory(removeCat.id);
      toast(`“${removeCat.name}” kategorisi silindi`);
    } catch (e) {
      toast(e.message);
    } finally {
      setRemoveCat(null);
      setBusy(false);
      load();
    }
  };

  const saveOrder = useHabitOrder((e) => {
    toast(`Sıra kaydedilemedi: ${e.message}`);
    load();
  });
  const move = (id, to) => {
    const next = moveHabit(data, id, to);
    setData(next);
    saveOrder(next);
    play('tap');
  };

  const list = data ?? [];
  const chosen = list.filter((h) => sel.has(h.id));
  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to="/">Bugün</BackLink>
        <button className="nav-btn" style={{ fontWeight: editing ? 600 : 400 }} onClick={() => (editing ? finishEdit() : setEditing(true))}>
          {editing ? 'Bitti' : 'Düzenle'}
        </button>
      </div>
      <h1 className="h1">Alışkanlıklar</h1>
      {data && (
        <div className="sub" style={{ marginTop: -8 }}>
          {list.length} / {HABIT_LIMIT} alışkanlık
        </div>
      )}

      <Alert>{error}</Alert>
      {!data && !error && <Skeleton height={68} count={5} />}
      {data && !list.length && (
        <div className="card empty">
          <div style={{ fontSize: 'var(--fs-16)', fontWeight: 600 }}>Henüz alışkanlık yok</div>
          <div className="sub">Küçük bir adımla başla: günde bir kez yapabileceğin bir şey seç.</div>
          <Link to="/aliskanlik/yeni" className="btn btn-strong" style={{ marginTop: 8 }}>
            <Sf name="plus" size={18} /> İlk alışkanlığını ekle
          </Link>
        </div>
      )}
      {editing && list.length > 0 && <SelectAllRow sel={sel} allIds={list.map((h) => h.id)} />}
      <Section title="YAPMAK İSTEDİKLERİM" list={list.filter((h) => h.kind === 'build')} editing={editing} sel={sel} onMove={move} />
      <Section title="BIRAKMAK İSTEDİKLERİM" list={list.filter((h) => h.kind === 'quit')} editing={editing} sel={sel} onMove={move} />
      {editing && <Categories list={categories} habits={list} onRemove={setRemoveCat} />}

      {/* Liste bosken ekleme dugmesi yukaridaki kartta */}
      {data && !list.length ? null : list.length >= HABIT_LIMIT ? (
        <div className="card sub" style={{ fontSize: 'var(--fs-16)', marginTop: 8 }}>
          En fazla {HABIT_LIMIT} alışkanlık takip edebilirsin. Yenisini eklemek için birini arşivle ya da sil; az ama düzenli alışkanlık daha kalıcı olur.
        </div>
      ) : (
        <Link to="/aliskanlik/yeni" className="row-card" style={{ color: 'var(--acc)', fontSize: 'var(--fs-16)', marginTop: 8 }}>
          <Sf name="plus" size={18} stroke={2.2} />
          Yeni Alışkanlık
        </Link>
      )}
      <Link to="/aliskanliklar/arsiv" className="row-card" style={{ justifyContent: 'space-between', fontSize: 'var(--fs-16)' }}>
        <span>Arşiv</span>
        <span className="sub" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {archivedCount}
          <Sf name="chevron.right" size={16} stroke={2.2} />
        </span>
      </Link>
      <div className="small" style={{ padding: '0 4px' }}>
        Arşivlenen alışkanlıklar silinmez; istediğin zaman geri getirebilirsin. Sırayı değiştirmek ya da kalıcı olarak silmek için “Düzenle”ye dokun.
      </div>

      {editing && list.length > 0 && (
        <SelectBar>
          <button className="btn btn-soft" disabled={!chosen.length || busy} onClick={() => archiveSelected(chosen)}>
            Arşivle{chosen.length ? ` (${chosen.length})` : ''}
          </button>
          <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} disabled={!chosen.length || busy} aria-haspopup="dialog" onClick={() => setConfirmDelete(true)}>
            Sil{chosen.length ? ` (${chosen.length})` : ''}
          </button>
        </SelectBar>
      )}
      {confirmDelete && chosen.length > 0 && (
        <BulkDeleteSheet habits={chosen} busy={busy} onConfirm={() => removeSelected(chosen)} onClose={() => setConfirmDelete(false)} />
      )}
      {removeCat && (
        <Sheet title={`“${removeCat.name}” kategorisi silinsin mi?`} action="Vazgeç" onClose={() => setRemoveCat(null)}>
          <div className="sub">
            {removeCat.n ? `İçindeki ${removeCat.n} alışkanlık ve geçmişi silinmez; Bugün’de “Diğer” altında görünür. ` : ''}Kategori geri getirilemez, istersen aynı adla yenisini açabilirsin.
          </div>
          <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} disabled={busy} onClick={removeCategory}>
            {busy ? 'Siliniyor…' : 'Kategoriyi Sil'}
          </button>
        </Sheet>
      )}
      {toastView}
    </Screen>
  );
}
