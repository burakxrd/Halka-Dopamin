import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { play } from '../../core/sound.js';
import { Sheet, Switch } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// Bugun ekranina eklenebilen bloklar. Kimlikler sunucudaki TODAY_WIDGETS (domain/Prefs.js) ile ayni olmali.
// mod: bagli oldugu modul kapaliysa blok gosterilmez ve eklenemez
// size: 'small' 1 sutun (yaninda kucuk blok yoksa satiri doldurur), 'wide' 2 sutun, 'tall' 2 sutun ve icerik kadar
export const WIDGETS = {
  ring: { title: 'Günün halkası', desc: 'Bugün ne kadarını tamamladığın', icon: 'target', color: '#ff6680', size: 'small' },
  streak: { title: 'Seri', desc: 'Kaç gündür halkanı dolduruyorsun', icon: 'flame', color: '#ffa057', size: 'small' },
  next: { title: 'Sıradaki', desc: 'Henüz yapmadığın ilk alışkanlık', icon: 'chevron.right', color: '#c47be0', size: 'wide' },
  habits: { title: 'Alışkanlıklar', desc: 'Her gün işaretlediğin alışkanlıkların', icon: 'checkmark', color: '#22c38e', size: 'tall' },
  craving: { title: 'Dürtü', desc: 'Aklın telefona kayınca 90 saniyelik nefes', icon: 'water.waves', color: '#ff6680', mod: 'modCraving', size: 'small' },
  friends: { title: 'Çember', desc: 'Arkadaşların ve dürtmeler', icon: 'person.2', color: '#2fa8ff', mod: 'modFriends', size: 'small' },
  breath: { title: 'Nefes', desc: 'Dokun, 8 saniye nefes al ver', icon: 'leaf', color: '#22c38e', size: 'small' },
  heatmap: { title: 'Son 4 hafta', desc: 'Halkanı doldurduğun günler', icon: 'calendar', color: '#7c6cff', size: 'wide' },
  quote: { title: 'Günün sözü', desc: 'Her gün yeni bir cümle', icon: 'sparkles', color: '#c47be0', size: 'wide' },
  focus: { title: 'Odak seansı', desc: 'Süre tut ve çalış', icon: 'timer', color: '#7c6cff', mod: 'modFocus', size: 'small' },
  program: { title: '21 günlük program', desc: 'Telefonu azaltmak için günün görevi', icon: 'iphone.slash', color: '#ffa057', mod: 'modPrograms', size: 'small' },
  evening: { title: 'Günü değerlendir', desc: 'Gün nasıl geçti, yarına bir söz', icon: 'moon', color: '#7c6cff', mod: 'modEvening', size: 'wide' },
  reminder: { title: 'Hatırlat', desc: 'Bir dahaki açılışta önüne çıkacak not', icon: 'bell', color: '#ffa057', size: 'wide' },
};

// Hic duzenlenmemis hesaplarin Bugun'u (Odak varsayilanda kapali)
export const DEFAULT_LAYOUT = ['ring', 'streak', 'next', 'habits', 'craving', 'friends', 'breath', 'heatmap', 'quote'];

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

// Her blok tam genislikte mi? Yarim blok, yaninda yarim blok yoksa satiri tek basina doldurur.
export const layoutSpans = (items) => {
  const wide = [];
  let col = 0;
  items.forEach((id, i) => {
    const half = WIDGETS[id]?.size === 'small';
    if (!half) {
      wide.push(true);
      col = 0;
    } else if (col === 0 && WIDGETS[items[i + 1]]?.size !== 'small') {
      wide.push(true);
    } else {
      wide.push(false);
      col = col === 0 ? 1 : 0;
    }
  });
  return wide;
};

const LONG_PRESS_MS = 450;
const PRESS_SLOP = 10; // bu kadar kayarsa basili tutma sayilmaz (sayfa kaydiriliyor)
const EDGE = 90; // ekran kenarina bu kadar yaklasinca sayfa kendiliginden kayar

// Bugun ekrani panosu: bloklar iki sutunlu izgarada.
// Bir bloga basili tutunca duzenleme modu acilir; bloklar tutulup surukleyerek tasinir, eksiyle kaldirilir.
export function TodayGrid({ items, editing, renderBlock, onStartEdit, onChange }) {
  const gridRef = useRef(null);
  const pressRef = useRef(null); // { x, y, timer }
  const dragRef = useRef(null);
  const pendingRef = useRef(null); // uzun basistan sonra, duzenleme modu cizilince baslayacak surukleme
  const latest = useRef(null);
  const [drop, setDrop] = useState(null); // { from, target, side }
  const wide = layoutSpans(items);
  latest.current = { items, wide, onChange };

  const cancelPress = () => {
    clearTimeout(pressRef.current?.timer);
    pressRef.current = null;
  };

  const beginDrag = (i, x, y, pointerId) => {
    const els = [...gridRef.current.children];
    const rects = els.map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top + window.scrollY, width: r.width, height: r.height };
    });
    const { items: list, wide: spans } = latest.current;
    // Surukleme sirasinda belge koordinatlari kullanilir: sayfa kayinca hedefler kaymaz
    const d = { from: i, el: els[i], x0: x, y0: y + window.scrollY, px: x, py: y, target: null, side: null };
    const update = () => {
      const py = d.py + window.scrollY;
      d.el.style.transform = `translate(${d.px - d.x0}px, ${py - d.y0}px) scale(1.03)`;
      const j = rects.findIndex((r, k) => k !== i && d.px >= r.left && d.px <= r.left + r.width && py >= r.top && py <= r.top + r.height);
      const r = rects[j];
      const side = j < 0 ? null : spans[j] ? (py < r.top + r.height / 2 ? 'top' : 'bottom') : d.px < r.left + r.width / 2 ? 'left' : 'right';
      const target = j < 0 ? null : j;
      if (target !== d.target || side !== d.side) {
        d.target = target;
        d.side = side;
        setDrop({ from: i, target, side });
      }
    };
    const onMove = (e) => {
      if (e.pointerId !== pointerId) return;
      d.px = e.clientX;
      d.py = e.clientY;
      update();
    };
    const blockTouch = (e) => e.cancelable && e.preventDefault(); // parmakla surukleme sayfayi kaydirmasin
    // Kenara yaklasinca sayfayi kaydir
    const tick = () => {
      const v = d.py < EDGE ? -(EDGE - d.py) / 6 : d.py > window.innerHeight - EDGE ? (d.py - window.innerHeight + EDGE) / 6 : 0;
      if (v) {
        window.scrollBy(0, v);
        update();
      }
      d.raf = requestAnimationFrame(tick);
    };
    d.stop = () => {
      cancelAnimationFrame(d.raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', blockTouch);
      d.el.style.transform = '';
      dragRef.current = null;
    };
    const end = () => {
      d.stop();
      setDrop(null);
      if (d.target == null) return;
      const rest = list.filter((_, k) => k !== i);
      const at = rest.indexOf(list[d.target]) + (d.side === 'bottom' || d.side === 'right' ? 1 : 0);
      rest.splice(at, 0, list[i]);
      if (rest.some((id, k) => id !== list[k])) {
        latest.current.onChange(rest);
        play('tap');
      }
    };
    dragRef.current = d;
    setDrop({ from: i, target: null, side: null });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', blockTouch, { passive: false });
    d.raf = requestAnimationFrame(tick);
  };

  // Uzun basis duzenleme modunu acti: bloklar yeni haliyle cizildikten sonra ayni dokunusla surukleme baslar
  useLayoutEffect(() => {
    const p = pendingRef.current;
    if (!p || !editing) return;
    pendingRef.current = null;
    window.removeEventListener('pointerup', p.lift);
    const i = items.indexOf(p.id);
    if (i >= 0) beginDrag(i, p.x, p.y, p.pointerId);
  });

  // Ayrilirken acik dinleyici ve zamanlayici kalmasin
  useEffect(
    () => () => {
      clearTimeout(pressRef.current?.timer);
      dragRef.current?.stop();
    },
    [],
  );

  const onPointerDown = (e, i) => {
    if (e.button > 0 || dragRef.current) return;
    if (editing) {
      e.preventDefault();
      beginDrag(i, e.clientX, e.clientY, e.pointerId);
      return;
    }
    if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const { clientX: x, clientY: y, pointerId } = e;
    const id = items[i];
    cancelPress();
    pressRef.current = {
      x,
      y,
      timer: setTimeout(() => {
        pressRef.current = null;
        navigator.vibrate?.(15);
        // Parmak duzenleme modu cizilmeden kalkarsa surukleme hic baslamaz
        const lift = () => (pendingRef.current = null);
        window.addEventListener('pointerup', lift, { once: true });
        pendingRef.current = { id, x, y, pointerId, lift };
        onStartEdit();
      }, LONG_PRESS_MS),
    };
  };
  const onPressMove = (e) => {
    const p = pressRef.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > PRESS_SLOP) cancelPress();
  };
  // Dokunmatikte uzun basis tarayici menusunu acmasin
  const onContextMenu = (e) => {
    if (editing || pressRef.current || dragRef.current || e.nativeEvent.pointerType === 'touch') e.preventDefault();
  };

  // Klavye: duzenleme modunda ok tuslari blogu bir onceki/sonraki yere tasir
  const onKey = (e, i) => {
    const to = ['ArrowUp', 'ArrowLeft'].includes(e.key) ? i - 1 : ['ArrowDown', 'ArrowRight'].includes(e.key) ? i + 1 : null;
    if (to == null || to < 0 || to >= items.length) return;
    e.preventDefault();
    onChange(move(items, i, to));
    requestAnimationFrame(() => gridRef.current?.children[to]?.querySelector('.block-shield')?.focus());
  };

  return (
    <div ref={gridRef} className={`today-grid ${editing ? 'editing' : ''}`}>
      {items.map((id, i) => (
        <div
          key={id}
          className={`today-block ${wide[i] ? '' : 'half'} ${drop?.from === i ? 'dragging' : ''}`}
          style={{ gridColumn: wide[i] ? '1 / -1' : undefined, '--i': i }}
          data-drop={drop?.target === i ? drop.side : undefined}
          onPointerDown={(e) => onPointerDown(e, i)}
          onPointerMove={onPressMove}
          onPointerUp={cancelPress}
          onPointerCancel={cancelPress}
          onPointerLeave={cancelPress}
          onContextMenu={onContextMenu}
        >
          <div className="block-body" inert={editing || undefined}>
            {renderBlock(id, wide[i])}
          </div>
          {editing && (
            <>
              <button className="block-shield" aria-label={`${WIDGETS[id].title}: taşımak için sürükle ya da ok tuşlarını kullan`} onKeyDown={(e) => onKey(e, i)} />
              <button
                className="layout-remove block-remove"
                aria-label={`${WIDGETS[id].title} kaldır`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onChange(items.filter((x) => x !== id))}
              >
                <span aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

// Duzenleme modunun alt kismi: ekle, tamamlananlar, bolumler, bitti
export function EditControls({ items, canAdd, showCompleted, onAdd, onShowCompleted, onDone }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
      {canAdd && (
        <button className="dashed-btn" onClick={onAdd}>
          + Ekle
        </button>
      )}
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
