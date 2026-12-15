import { useState } from 'react';
import { Sheet } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// Toplu secim: secili kimlikler, tek tek ve hepsini secme
export function useSelection() {
  const [ids, setIds] = useState(() => new Set());
  const toggle = (id) =>
    setIds((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const setAll = (all) => setIds(new Set(all));
  const clear = () => setIds(new Set());
  return { ids, has: (id) => ids.has(id), toggle, setAll, clear };
}

// Satirin solundaki secim dairesi
export function SelectDot({ on, label, onToggle }) {
  return (
    <button role="checkbox" aria-checked={on} aria-label={label} className={`checkbox${on ? ' on' : ''}`} style={{ background: on ? undefined : 'transparent' }} onClick={onToggle}>
      <Sf name="checkmark" size={15} stroke={2.6} />
    </button>
  );
}

// Listenin ustu: "Tumunu sec" / "Secimi kaldir" ve secili sayisi
export function SelectAllRow({ sel, allIds }) {
  const all = allIds.length > 0 && allIds.every((id) => sel.has(id));
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
      <button className="nav-btn" onClick={() => (all ? sel.clear() : sel.setAll(allIds))}>
        {all ? 'Seçimi Kaldır' : 'Tümünü Seç'}
      </button>
      <span className="sub">{sel.ids.size} seçili</span>
    </div>
  );
}

// Altta sabit duran islem cubugu; hicbir sey secili degilken dugmeler kapali
export function SelectBar({ children }) {
  return <div className="select-bar">{children}</div>;
}

// Kalici silme onayi: kac aliskanlik ve hangileri silinecegini adiyla soyler
export function BulkDeleteSheet({ habits, busy, onConfirm, onClose }) {
  const names = habits.slice(0, 5).map((h) => `“${h.name}”`).join(', ');
  const more = habits.length > 5 ? ` ve ${habits.length - 5} tane daha` : '';
  return (
    <Sheet title={`${habits.length} alışkanlık kalıcı olarak silinsin mi?`} action="Vazgeç" onClose={onClose}>
      <div className="sub">
        {names}
        {more} ve tüm geçmişleri silinir; Gelişim’den de kalkar. Bu geri alınamaz.
      </div>
      <button className="btn" style={{ background: 'var(--red)', color: '#fff' }} disabled={busy} onClick={onConfirm}>
        {busy ? 'Siliniyor…' : `${habits.length} Alışkanlığı Sil`}
      </button>
    </Sheet>
  );
}
