import { useCallback, useEffect, useState } from 'react';
import { habitApi } from '../../core/api.js';
import { Link } from 'react-router-dom';
import { Alert, BackLink, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { BulkDeleteSheet, SelectAllRow, SelectBar, SelectDot, useSelection } from './BulkSelect.jsx';

const monthName = (iso) => new Date(iso).toLocaleDateString('tr-TR', { month: 'long' });

export default function ArchivePage() {
  const [list, setList] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [toast, toastView] = useToast();
  // "Sec" modu: arsivdekiler topluca kalici silinir
  const [selecting, setSelecting] = useState(false);
  const sel = useSelection();
  const [confirmMany, setConfirmMany] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    habitApi
      .archived()
      .then((l) => {
        setList(l);
        setError('');
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const restore = async (h) => {
    setBusy(true); // cift dokunus ikinci istek gondermesin
    try {
      await habitApi.restore(h.id);
      load();
      toast(`${h.name} alışkanlıklara döndü`, async () => {
        try {
          await habitApi.archive(h.id);
          load();
        } catch (e) {
          toast(e.message || 'Geri alınamadı.');
        }
      });
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const h = confirm;
    setConfirm(null);
    try {
      await habitApi.remove(h.id);
      load();
      toast('Kalıcı olarak silindi');
    } catch (e) {
      toast(e.message);
    }
  };

  const stopSelecting = () => {
    sel.clear();
    setSelecting(false);
  };

  const chosen = (list ?? []).filter((h) => sel.has(h.id));
  const removeMany = async () => {
    setBusy(true);
    try {
      const r = await habitApi.removeMany(chosen.map((h) => h.id));
      setConfirmMany(false);
      stopSelecting();
      load();
      toast(`${r.removed} alışkanlık kalıcı olarak silindi`);
    } catch (e) {
      setConfirmMany(false);
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to="/aliskanliklar">Alışkanlıklar</BackLink>
        {list?.length > 0 && (
          <button className="nav-btn" style={{ fontWeight: selecting ? 600 : 400 }} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
            {selecting ? 'Bitti' : 'Seç'}
          </button>
        )}
      </div>
      <div>
        <h1 className="h1">Arşiv</h1>
        <div className="sub">Ara verdiğin alışkanlıklar burada durur. Geçmişleri silinmez.</div>
      </div>

      <Alert>{error}</Alert>
      {list?.length > 0 && (
        <>
          {selecting && <SelectAllRow sel={sel} allIds={list.map((h) => h.id)} />}
          <div className="list-card">
            {list.map((h) => (
              <div key={h.id} className="list-row">
                {selecting && <SelectDot on={sel.has(h.id)} label={`${h.name} seç`} onToggle={() => sel.toggle(h.id)} />}
                {/* Satira dokunmak yalnizca secim modunda bir sey yapar; kalici silme sadece "Sil" dugmesinde */}
                <ArchiveItem selecting={selecting} label={`${h.name} seç`} onToggle={() => sel.toggle(h.id)}>
                  <span className="row-icon" style={{ background: h.color }}>
                    <Sf name="archivebox" size={16} stroke={2} />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block' }}>{h.name}</span>
                    <span className="small" style={{ display: 'block' }}>
                      {h.successDays} gün yapıldı · arşivlendi: {monthName(h.archivedAt)}
                    </span>
                  </span>
                </ArchiveItem>
                {!selecting && (
                  <>
                    <button className="shield" style={{ border: 0 }} disabled={busy} onClick={() => restore(h)}>
                      Geri Getir
                    </button>
                    <button className="nav-btn" style={{ color: 'var(--red)' }} aria-haspopup="dialog" aria-label={`${h.name} kalıcı olarak sil`} onClick={() => setConfirm(h)}>
                      Sil
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="small" style={{ padding: '0 4px' }}>
            “Sil” kalıcı olarak siler. Silinen alışkanlığın geçmişi Gelişim’den de kalkar. Birden fazlasını silmek için “Seç”e dokun.
          </div>
          {selecting && (
            <SelectBar>
              <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} disabled={!chosen.length || busy} aria-haspopup="dialog" onClick={() => setConfirmMany(true)}>
                Sil{chosen.length ? ` (${chosen.length})` : ''}
              </button>
            </SelectBar>
          )}
        </>
      )}

      {!list && !error && <Skeleton height={68} count={4} />}
      {list && !list.length && (
        <div className="card empty">
          <Sf name="archivebox" size={28} stroke={2} style={{ alignSelf: 'center', color: 'var(--sub2)' }} />
          <div style={{ fontSize: 'var(--fs-16)', fontWeight: 600 }}>Arşiv boş</div>
          <div className="sub">Arşivlediğin alışkanlıkları burada görürsün.</div>
          <Link to="/aliskanliklar" className="btn btn-soft" style={{ marginTop: 8 }}>
            Alışkanlıklarıma dön
          </Link>
        </div>
      )}

      {confirm && (
        <Sheet title="Kalıcı olarak silinsin mi?" action="Vazgeç" onClose={() => setConfirm(null)}>
          <div className="sub">“{confirm.name}” ve tüm geçmişi silinir. Bu geri alınamaz.</div>
          <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} onClick={remove}>
            Kalıcı Olarak Sil
          </button>
        </Sheet>
      )}
      {confirmMany && chosen.length > 0 && <BulkDeleteSheet habits={chosen} busy={busy} onConfirm={removeMany} onClose={() => setConfirmMany(false)} />}
      {toastView}
    </Screen>
  );
}

const ArchiveItem = ({ selecting, label, onToggle, children }) =>
  selecting ? (
    <button className="archive-item" aria-label={label} onClick={onToggle}>
      {children}
    </button>
  ) : (
    <div className="archive-item">{children}</div>
  );
