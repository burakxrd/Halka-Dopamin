import { useCallback, useEffect, useState } from 'react';
import { habitApi } from '../../core/api.js';
import { BackLink, Screen, Sheet, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

const monthName = (iso) => new Date(iso).toLocaleDateString('tr-TR', { month: 'long' });

export default function ArchivePage() {
  const [list, setList] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [toast, toastView] = useToast({ low: true });

  const load = useCallback(() => {
    habitApi.archived().then(setList).catch(() => setList([]));
  }, []);
  useEffect(load, [load]);

  const restore = async (h) => {
    try {
      await habitApi.restore(h.id);
      load();
      toast(`${h.name} alışkanlıklara döndü`, async () => {
        await habitApi.archive(h.id);
        load();
      });
    } catch (e) {
      toast(e.message);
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

  return (
    <Screen>
      <BackLink to="/aliskanliklar">Alışkanlıklar</BackLink>
      <div>
        <h1 className="h1">Arşiv</h1>
        <div className="sub">Ara verdiğin alışkanlıklar burada bekler. Geçmişleri silinmez.</div>
      </div>

      {list?.length > 0 && (
        <>
          <div className="list-card">
            {list.map((h) => (
              <div key={h.id} className="list-row">
                <button className="archive-item" aria-label={`${h.name} sil`} onClick={() => setConfirm(h)}>
                  <span className="row-icon" style={{ background: h.color }}>
                    <Sf name="archivebox" size={16} stroke={2} />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block' }}>{h.name}</span>
                    <span className="small" style={{ display: 'block' }}>
                      {h.successDays} gün yapıldı · {monthName(h.archivedAt)}’da ara verildi
                    </span>
                  </span>
                </button>
                <button className="shield" style={{ border: 0 }} onClick={() => restore(h)}>
                  Geri Getir
                </button>
              </div>
            ))}
          </div>
          <div className="small" style={{ padding: '0 4px' }}>
            Satıra dokunarak kalıcı olarak silebilirsin. Silinen alışkanlığın geçmişi Gelişim’den de kalkar.
          </div>
        </>
      )}

      {list && !list.length && (
        <div className="card empty">
          <Sf name="archivebox" size={28} stroke={2} style={{ alignSelf: 'center', color: 'var(--sub2)' }} />
          <div style={{ fontSize: 17, fontWeight: 600 }}>Arşiv boş</div>
          <div className="sub">Ara verdiğin alışkanlıklar burada bekler.</div>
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
      {toastView}
    </Screen>
  );
}
