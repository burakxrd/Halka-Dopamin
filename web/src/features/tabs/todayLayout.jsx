import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { play } from '../../core/sound.js';
import { Sheet, Switch } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// Bugun ekranina eklenebilen bloklar. Kimlikler sunucudaki TODAY_WIDGETS (domain/Prefs.js) ile ayni olmali.
// mod: bagli oldugu modul kapaliysa blok gosterilmez ve eklenemez
export const WIDGETS = {
  ring: { title: 'Günün halkası', desc: 'Bugün ne kadarını tamamladığın ve serin', icon: 'target', color: '#ff5f8f' },
  habits: { title: 'Alışkanlıklar', desc: 'Her gün işaretlediğin alışkanlıkların', icon: 'checkmark', color: '#30d158' },
  craving: { title: 'Canım çekiyor', desc: 'Aklın telefona kayınca 90 saniyelik nefes', icon: 'water.waves', color: '#ff375f', mod: 'modCraving' },
  evening: { title: 'Günü değerlendir', desc: 'Gün nasıl geçti, yarına bir söz', icon: 'moon', color: '#5e5ce6', mod: 'modEvening' },
  focus: { title: 'Odak seansı', desc: 'Süre tut ve çalış', icon: 'sunrise', color: '#20b8a0', mod: 'modFocus' },
  program: { title: '21 günlük program', desc: 'Telefonu azaltmak için günün görevi', icon: 'iphone.slash', color: '#ff9f0a', mod: 'modPrograms' },
  reminder: { title: 'Hatırlat', desc: 'Bir dahaki açılışta önüne çıkacak not', icon: 'bell', color: '#ff9f0a' },
  friends: { title: 'Arkadaş haberleri', desc: 'Dürtmeler ve sırası gelen oyunlar', icon: 'person', color: '#0a84ff', mod: 'modFriends' },
};

export const widgetOn = (prefs, id) => Boolean(WIDGETS[id]) && (!WIDGETS[id].mod || prefs[WIDGETS[id].mod] !== false);

const Badge = ({ id, size = 36 }) => (
  <span className="badge" style={{ background: WIDGETS[id].color, width: size, height: size, borderRadius: size * 0.28, flex: 'none' }}>
    <Sf name={WIDGETS[id].icon} size={size * 0.55} />
  </span>
);

// Bloklarin listesinden secip ekleme
export function AddSheet({ items, prefs, onAdd, onClose }) {
  const left = Object.keys(WIDGETS).filter((id) => widgetOn(prefs, id) && !items.includes(id));
  return (
    <Sheet title="Ekle" action="Vazgeç" onClose={onClose}>
      <div className="sub">Bugün ekranında görmek istediğini seç. Sonra sürükleyerek yerini değiştirebilirsin.</div>
      {left.length ? (
        <div className="list-card" style={{ background: 'var(--field)' }}>
          {left.map((id) => (
            <button key={id} className="list-row" style={{ gap: 12, padding: '10px 16px' }} onClick={() => onAdd(id)}>
              <Badge id={id} />
              <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                <span style={{ display: 'block', fontWeight: 600 }}>{WIDGETS[id].title}</span>
                <span className="small">{WIDGETS[id].desc}</span>
              </span>
              <Sf name="plus" size={18} stroke={2.4} style={{ color: 'var(--acc)' }} />
            </button>
          ))}
        </div>
      ) : (
        <div className="sub" style={{ textAlign: 'center', padding: '12px 0' }}>
          Hepsini ekledin.
        </div>
      )}
    </Sheet>
  );
}

const move = (list, from, to) => {
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
};

// Duzenleme modu: tutamaktan surukleyerek siralama, eksi ile kaldirma
export function LayoutEditor({ items, showCompleted, onChange, onAdd, onShowCompleted, onDone }) {
  const listRef = useRef(null);
  const dragRef = useRef(null);
  const [drag, setDrag] = useState(null); // { from, to, dy, slot }

  const start = (e, i) => {
    if (e.button > 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rows = [...listRef.current.children].map((el) => el.getBoundingClientRect());
    const gap = rows.length > 1 ? rows[1].top - rows[0].bottom : 8;
    dragRef.current = { from: i, to: i, y0: e.clientY, rows };
    setDrag({ from: i, to: i, dy: 0, slot: rows[i].height + gap });
  };
  const onMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dy = e.clientY - d.y0;
    const r = d.rows[d.from];
    const center = r.top + r.height / 2 + dy;
    // Yeni yer: surukleneni gecen satirlarin sayisi
    const to = d.rows.filter((x, j) => j !== d.from && x.top + x.height / 2 < center).length;
    d.to = to;
    setDrag((s) => s && { ...s, dy, to });
  };
  const end = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (d && d.to !== d.from) {
      onChange(move(items, d.from, d.to));
      play('tap');
    }
  };
  // Klavye: yukari/asagi ok tasir
  const onKey = (e, i) => {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null;
    if (to == null || to < 0 || to >= items.length) return;
    e.preventDefault();
    onChange(move(items, i, to));
    requestAnimationFrame(() => listRef.current?.children[to]?.querySelector('.drag-handle')?.focus());
  };

  const shift = (j) => {
    if (!drag) return 0;
    if (j === drag.from) return drag.dy;
    if (drag.from < drag.to && j > drag.from && j <= drag.to) return -drag.slot;
    if (drag.from > drag.to && j >= drag.to && j < drag.from) return drag.slot;
    return 0;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="sub" style={{ fontSize: 15 }}>
        {items.length ? 'Tutamaktan sürükleyerek sırasını değiştir, istemediğini kaldır.' : 'Henüz bir şey eklemedin.'}
      </div>
      <div ref={listRef} className="layout-list">
        {items.map((id, j) => (
          <div
            key={id}
            className={`layout-row ${drag?.from === j ? 'dragging' : ''}`}
            style={{ transform: `translateY(${shift(j)}px)`, transition: drag?.from === j ? 'none' : undefined }}
          >
            <button className="layout-remove" aria-label={`${WIDGETS[id].title} kaldır`} onClick={() => onChange(items.filter((x) => x !== id))}>
              <span aria-hidden="true" />
            </button>
            <Badge id={id} size={32} />
            <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{WIDGETS[id].title}</span>
            <button
              className="drag-handle"
              aria-label={`${WIDGETS[id].title} taşı (ok tuşlarıyla)`}
              onPointerDown={(e) => start(e, j)}
              onPointerMove={onMove}
              onPointerUp={end}
              onPointerCancel={end}
              onKeyDown={(e) => onKey(e, j)}
            >
              <Sf name="line.2.horizontal" size={20} stroke={2.2} />
            </button>
          </div>
        ))}
      </div>
      <button className="dashed-btn" onClick={onAdd}>
        + Ekle
      </button>
      {items.includes('habits') && (
        <div className="list-card">
          <div className="setting-row">
            <span>Tamamlanan alışkanlıkları göster</span>
            <Switch checked={showCompleted} onChange={onShowCompleted} label="Tamamlanan alışkanlıkları göster" />
          </div>
        </div>
      )}
      <Link to="/moduller" className="link" style={{ alignSelf: 'center', fontSize: 16, minHeight: 44, display: 'flex', alignItems: 'center' }}>
        Uygulamanın Bölümlerini Düzenle
      </Link>
      <button className="btn btn-primary" onClick={onDone}>
        Bitti
      </button>
    </div>
  );
}
