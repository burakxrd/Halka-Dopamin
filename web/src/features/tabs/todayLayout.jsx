import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { play } from '../../core/sound.js';
import { Sheet, Switch } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { haptic } from '../../core/haptic.js';

// Bugun ekranina eklenebilen bloklar. Kimlikler sunucudaki TODAY_WIDGETS (domain/Prefs.js) ile ayni olmali.
// mod: bagli oldugu modul kapaliysa blok gosterilmez ve eklenemez
// size: varsayilan boyut. 'small' 1 sutun, 'wide' 2 sutun, 'tall' 2 sutun ve icerik kadar (yalnizca liste).
// fixed: boyutu degismez (dar alanda kullanilamayan kutular)
export const WIDGETS = {
  ring: { title: 'Günün halkası', desc: 'Bugün ne kadarını tamamladığın', icon: 'target', color: '#ff6680', size: 'wide' },
  streak: { title: 'Seri', desc: 'En az bir alışkanlık yaptığın art arda günler', icon: 'flame', color: '#ffa057', size: 'wide' },
  next: { title: 'Sıradaki', desc: 'Henüz yapmadığın ilk alışkanlık', icon: 'chevron.right', color: '#c47be0', size: 'wide' },
  habits: { title: 'Alışkanlıklar', desc: 'Her gün işaretlediğin alışkanlıkların', icon: 'checkmark', color: '#22c38e', size: 'tall' },
  todos: { title: 'Bana verilen işler', desc: 'Ortak projelerde senin yapacağın işler', icon: 'checkmark', color: '#2fa8ff', mod: 'modFriends', size: 'wide' },
  heatmap: { title: 'Son 4 hafta', desc: 'En az bir alışkanlık yaptığın günler', icon: 'calendar', color: '#7c6cff', size: 'wide' },
  quit: { title: 'Sigarasız sayaç', desc: 'Akciğer barı, süre ve cebinde kalan para', icon: 'heart', color: '#ff7fa6', size: 'wide' },
  payments: { title: 'Düzenli ödemeler', desc: 'Sıradaki ödeme ve bu ayın toplamı', icon: 'banknote', color: '#7c6cff', size: 'wide' },
  focus: { title: 'Odak seansı', desc: 'Süre tut ve çalış', icon: 'timer', color: '#7c6cff', mod: 'modFocus', size: 'small' },
  program: { title: '21 günlük program', desc: 'Telefonu azaltmak için günün görevi', icon: 'iphone.slash', color: '#ffa057', mod: 'modPrograms', size: 'small' },
  evening: { title: 'Günü değerlendir', desc: 'Akşam 20:00’den sonra görünür', icon: 'moon', color: '#7c6cff', mod: 'modEvening', size: 'wide', fixed: true },
  reminder: { title: 'Hatırlat', desc: 'Zamanı gelince telefonuna bildirim gönderen notlar', icon: 'bell', color: '#ffa057', size: 'wide', fixed: true },
};

// Hic duzenlenmemis hesaplarin Bugun'u (Odak varsayilanda kapali; 'todos' yalnizca arkadas grubu olana gorunur). 'friends' kutu degil, arkadas gruplarinin yeri (withGroups)
export const DEFAULT_LAYOUT = ['ring', 'streak', 'next', 'habits', 'todos', 'friends', 'heatmap'];

// Ortak projeler tek tek eklenir; her kartin kimligi project:<proje kimligi>. Yeni proje kendiliginden gelmez.
const PROJECT = { title: 'Ortak proje', desc: 'Ortak proje', icon: 'lightbulb', color: '#ffa057', mod: 'modFriends', size: 'small' };
export const projectWidget = (projectId) => `project:${projectId}`;
export const projectIdOf = (id) => (id.startsWith('project:') ? id.slice(8) : null);
// Gruplar da (arkadas grubu, sinif, ekip...) tek tek eklenir: group:<grup kimligi>
const GROUP = { title: 'Grup', desc: 'Grup', icon: 'person.2', color: '#2fa8ff', mod: 'modFriends', size: 'small' };
export const groupWidget = (groupId) => `group:${groupId}`;
export const groupIdOf = (id) => (id.startsWith('group:') ? id.slice(6) : null);
// Eskiden butun arkadas gruplari tek 'friends' kutusundaydi. Duzendeki yerine her grubun kendi kutusu gelir.
// Gruplar inene kadar ya da hic grup yokken yerini GROUPS_SLOT tutar; kaydederken yeniden 'friends' olur.
export const GROUPS_SLOT = groupWidget('bekliyor');
export const withGroups = (ids, groups) =>
  ids.flatMap((id) => {
    if (id !== 'friends') return [id];
    return groups?.length ? groups.map((g) => groupWidget(g.id)).filter((x) => !ids.includes(x)) : [GROUPS_SLOT];
  });
export const toSaved = (ids) => ids.map((id) => (id === GROUPS_SLOT ? 'friends' : id));
export const widgetOf = (id) => WIDGETS[id] ?? (projectIdOf(id) ? PROJECT : groupIdOf(id) ? GROUP : undefined);

// Kaldirilan kutular (Nefes, Gunun sozu, Durtu) kayitli duzende dursa da widgetOf onlari tanimaz: gosterilmez
export const widgetOn = (prefs, id) => {
  const w = widgetOf(id);
  return Boolean(w) && (!w.mod || prefs[w.mod] !== false);
};

const Badge = ({ icon, size = 36 }) => (
  <span className="badge badge-mono" style={{ width: size, height: size, borderRadius: size * 0.28, flex: 'none' }}>
    <Sf name={icon} size={size * 0.55} />
  </span>
);

// Bloklarin listesinden secip ekleme. options: [{ id, title, desc, icon, color }]
export function AddSheet({ options, onAdd, onClose }) {
  return (
    <Sheet title="Ekle" action="Bitti" onClose={onClose}>
      <div className="sub">Bugün ekranında görmek istediğini seç. Sonra sürükleyerek yerini değiştirebilirsin.</div>
      {options.length ? (
        <div className="list-card" style={{ background: 'var(--field)' }}>
          {options.map((w) => (
            <button key={w.id} className="list-row" style={{ gap: 12, padding: '8px 16px' }} onClick={() => onAdd(w.id)}>
              <Badge icon={w.icon} />
              <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                <span style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{w.title}</span>
                <span className="small">{w.desc}</span>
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

export const move = (list, from, to) => {
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
};

// Boyutu degistirilebilir mi? (uzun liste ve sabit kutular hayir)
export const resizable = (id) => {
  const w = widgetOf(id);
  return Boolean(w) && w.size !== 'tall' && !w.fixed;
};

// Kutunun boyutu: kullanicinin sectigi, yoksa varsayilan. Degistirilemeyen kutu hep varsayilaninda.
// Boyutu secilmemis grup, eski Arkadaslar kutusunun boyutunu alir.
export const sizeOf = (sizes, id) => (resizable(id) ? (sizes?.[id] ?? (groupIdOf(id) ? sizes?.friends : null) ?? widgetOf(id).size) : (widgetOf(id)?.size ?? 'wide'));

// Her blok tam genislikte mi? Kucuk blok her zaman yarim genislikte kalir (yaninda kutu yoksa yer bos kalir):
// boyut dugmesi gorunenle tutarli olur ve surukleme sirasinda kutular genisleyip daralarak ziplamaz.
export const layoutSpans = (items, sizes) => items.map((id) => sizeOf(sizes, id) !== 'small');

const LONG_PRESS_MS = 400; // duzenleme modunu acan basili tutma
const EDIT_HOLD_MS = 150; // duzenleme modunda dokunmatikte tasimayi baslatan kisa basis (daha kisa kaydirmaysa kaydirma)
const PRESS_SLOP = 10; // bu kadar kayarsa basili tutma sayilmaz (sayfa kaydiriliyor)
const TAP_SLOP = 6; // bundan az oynayan surukleme dokunus sayilir (kutu menusu acilir)
const EDGE = 90; // ekran kenarina bu kadar yaklasinca sayfa kendiliginden kayar
const SWAP_LOCK_MS = 120; // yer degistirdikten hemen sonra yeni degisim yok (titremesin)
// Bu ogelerde basili tutmak duzenleme modunu acmaz: kendi islevleri var (aliskanliga uzun basinca secenekler,
// butonlar, yazi alanlari, alttan acilan pencereler)
const NO_DRAG = 'input, textarea, select, [contenteditable="true"], .ghabit, .grad-btn, .small-pill, .dashed-btn, .reminder-card button, .sheet-layer';
const SPRING = 'transform 0.42s cubic-bezier(0.34, 1.45, 0.64, 1)';

// Bugun panosu: iki sutunlu izgara. Bir kutuya basili tutunca duzenleme modu acilir; kutu parmagi izler,
// baska kutunun ustune gelince yer degistirir, digerleri yayli animasyonla kayar. Birakinca yerine oturur.
// Aliskanliklar kutusu isaretlemenin tek yeri: kaldirilamaz (UX-303)
export const removable = (id) => id !== 'habits';

export function TodayGrid({ items, sizes, editing, titleOf, renderBlock, onStartEdit, onChange, onResize, onRemove, onMenu }) {
  const gridRef = useRef(null);
  const els = useRef(new Map()); // kimlik -> kutu ogesi
  const [order, setOrder] = useState(null); // surukleme sirasindaki canli sira
  const [dragId, setDragId] = useState(null);
  const dragRef = useRef(null);
  const pressRef = useRef(null); // basili tutma bekleniyor
  const pendingRef = useRef(null); // duzenleme modu cizilince baslayacak surukleme
  const prevRef = useRef(null); // FLIP: sira degismeden onceki yerler
  const latest = useRef(null);
  latest.current = { items, sizes, onChange, onMenu };
  const list = order ?? items;
  const wide = layoutSpans(list, sizes);

  // Kutunun izgaradaki yeri (transform'dan bagimsiz), ekran koordinatinda
  const slot = (id) => {
    const el = els.current.get(id);
    const g = gridRef.current.getBoundingClientRect();
    return { left: g.left + el.offsetLeft, top: g.top + el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
  };
  const snapshot = () => new Map([...els.current].map(([id, el]) => [id, { x: el.offsetLeft, y: el.offsetTop }]));

  // Surukleneni parmagin altina koy
  const place = () => {
    const d = dragRef.current;
    if (!d) return;
    const s = slot(d.id);
    d.el.style.transform = `translate(${d.px - d.gx - s.left}px, ${d.py - d.gy - s.top}px) scale(1.05)`;
  };

  // Parmagin altindaki kutuyla yer degistir
  const hitTest = () => {
    const d = dragRef.current;
    const now = performance.now();
    if (now < d.lockUntil) return;
    const over = d.order.find((id) => {
      if (id === d.id) return false;
      const r = slot(id);
      return d.px >= r.left && d.px <= r.left + r.width && d.py >= r.top && d.py <= r.top + r.height;
    });
    const inside = (r, x, y) => x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height;
    let target = over;
    let to = over ? d.order.indexOf(over) : -1;
    if (!over) {
      // Bos yarim hucre: yaninda kutu olmayan kucuk kutunun bos tarafi. Kucuk kutu oraya yerlesir.
      const small = sizeOf(latest.current.sizes, d.id) === 'small';
      const lone = small
        ? d.order.find((id) => {
            if (id === d.id || sizeOf(latest.current.sizes, id) !== 'small') return false;
            const r = slot(id);
            if (d.py < r.top || d.py > r.top + r.height || inside(r, d.px, d.py)) return false;
            // bos tarafta baska kutu (surukleneni de sayarak) olmamali
            return !d.order.some((o) => o !== id && inside(slot(o), d.px, d.py));
          })
        : null;
      if (!lone) {
        d.lastTarget = null;
        return;
      }
      const r = slot(lone);
      const from = d.order.indexOf(d.id);
      const at = d.order.indexOf(lone) + (d.px > r.left + r.width ? 1 : 0);
      to = at > from ? at - 1 : at; // surukleneni listeden cikarinca indeks kayar
      target = `hole:${lone}`;
    }
    if (target === d.lastTarget) return; // ayni hedef: parmak cikana kadar tekrar degistirme
    const next = move(d.order, d.order.indexOf(d.id), to);
    if (next.every((x, k) => x === d.order[k])) return;
    prevRef.current = snapshot();
    d.order = next;
    d.lastTarget = target;
    d.lockUntil = now + SWAP_LOCK_MS;
    setOrder(next);
  };

  // Sira degisince digerleri eski yerlerinden yeni yerlerine yayli kayar (FLIP)
  useLayoutEffect(() => {
    const prev = prevRef.current;
    prevRef.current = null;
    if (prev) {
      for (const [id, el] of els.current) {
        if (id === dragRef.current?.id) continue;
        const p = prev.get(id);
        if (!p) continue;
        const dx = p.x - el.offsetLeft;
        const dy = p.y - el.offsetTop;
        if (!dx && !dy) continue;
        el.style.transition = 'none';
        el.style.transform = `translate(${dx}px, ${dy}px)`;
        el.getBoundingClientRect(); // eski yeri boyat, sonra animasyonla birak
        el.style.transition = SPRING;
        el.style.transform = '';
      }
    }
    place();
    // Yalnizca sira degisince calisir; place ve slot her cizimde ayni ref'leri okur
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order]);

  const beginDrag = (id, x, y, pointerId, fromEdit) => {
    const el = els.current.get(id);
    if (!el) return;
    const s = slot(id);
    const d = { id, el, order: [...latest.current.items], gx: x - s.left, gy: y - s.top, x0: x, y0: y, px: x, py: y, moved: false, fromEdit, lastTarget: null, lockUntil: 0 };
    dragRef.current = d;
    el.style.transition = 'none';
    setDragId(id);
    setOrder(d.order);
    const onMove = (e) => {
      if (e.pointerId !== pointerId) return;
      d.px = e.clientX;
      d.py = e.clientY;
      if (Math.hypot(d.px - d.x0, d.py - d.y0) > TAP_SLOP) d.moved = true;
      place();
      hitTest();
    };
    const blockTouch = (e) => e.cancelable && e.preventDefault(); // tasirken sayfa kaymasin
    const tick = () => {
      const v = d.py < EDGE ? -(EDGE - d.py) / 6 : d.py > window.innerHeight - EDGE ? (d.py - window.innerHeight + EDGE) / 6 : 0;
      if (v) {
        window.scrollBy(0, v);
        place();
        hitTest();
      }
      d.raf = requestAnimationFrame(tick);
    };
    d.stop = () => {
      cancelAnimationFrame(d.raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', blockTouch);
      dragRef.current = null;
    };
    const end = () => {
      d.stop();
      // Birakinca yerine yayla oturur
      el.style.transition = SPRING;
      el.style.transform = '';
      setTimeout(() => (el.style.transition = ''), 450);
      setDragId(null);
      setOrder(null);
      const { items: before, onChange: save } = latest.current;
      if (d.order.some((x, k) => x !== before[k])) {
        save(d.order);
        play('tap');
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', blockTouch, { passive: false });
    d.raf = requestAnimationFrame(tick);
  };

  // Uzun basis duzenleme modunu acti: kutular yeni haliyle cizildikten sonra ayni dokunusla surukleme baslar
  useLayoutEffect(() => {
    const p = pendingRef.current;
    if (!p || !editing) return;
    pendingRef.current = null;
    window.removeEventListener('pointerup', p.lift);
    beginDrag(p.id, p.x, p.y, p.pointerId, false);
  });

  // Ayrilirken acik dinleyici ve zamanlayici kalmasin
  useEffect(
    () => () => {
      clearTimeout(pressRef.current?.timer);
      dragRef.current?.stop();
    },
    [],
  );

  const cancelPress = () => {
    clearTimeout(pressRef.current?.timer);
    pressRef.current = null;
  };

  const onPointerDown = (e, id) => {
    if (e.button > 0 || dragRef.current) return;
    const { clientX: x, clientY: y, pointerId, pointerType } = e;
    if (editing) {
      // Fare hemen tasir; parmak kisa basili tutunca (hemen kayarsa sayfa kayar)
      if (pointerType === 'mouse') {
        e.preventDefault();
        beginDrag(id, x, y, pointerId, true);
        return;
      }
      cancelPress();
      pressRef.current = { x, y, timer: setTimeout(() => ((pressRef.current = null), beginDrag(id, x, y, pointerId, true)), EDIT_HOLD_MS) };
      return;
    }
    if (e.target.closest(NO_DRAG)) return; // kendi dokunusu/uzun basisi olan kontroller
    cancelPress();
    pressRef.current = {
      x,
      y,
      timer: setTimeout(() => {
        pressRef.current = null;
        haptic('tap');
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
  // Duzenleme modunda kisa dokunus bir sey acmaz: tasima surukleyerek, kaldirma ve boyut kosedeki dugmelerle.
  // Kutu menusu yalnizca klavye ve ekran okuyucu icin (UI-11), asagidaki block-shield'dan acilir.
  const onPressUp = () => cancelPress();
  // Uzun basis tarayici menusunu acmasin
  const onContextMenu = (e) => {
    if (editing || pressRef.current || dragRef.current || e.nativeEvent.pointerType === 'touch') e.preventDefault();
  };

  // Klavye: duzenleme modunda ok tuslari kutuyu bir onceki/sonraki yere tasir
  const onKey = (e, i) => {
    const to = ['ArrowUp', 'ArrowLeft'].includes(e.key) ? i - 1 : ['ArrowDown', 'ArrowRight'].includes(e.key) ? i + 1 : null;
    if (to == null || to < 0 || to >= items.length) return;
    e.preventDefault();
    onChange(move(items, i, to));
    requestAnimationFrame(() => els.current.get(items[i])?.querySelector('.block-shield')?.focus());
  };

  return (
    <div ref={gridRef} className={`today-grid ${editing ? 'editing' : ''}`}>
      {list.map((id, i) => {
        const size = sizeOf(sizes, id);
        return (
          <div
            key={id}
            ref={(el) => (el ? els.current.set(id, el) : els.current.delete(id))}
            className={`today-block ${wide[i] ? '' : 'half'} ${dragId === id ? 'dragging' : ''}`}
            style={{ gridColumn: wide[i] ? '1 / -1' : undefined, '--i': i }}
            onPointerDown={(e) => onPointerDown(e, id)}
            onPointerMove={onPressMove}
            onPointerUp={onPressUp}
            onPointerCancel={cancelPress}
            onContextMenu={onContextMenu}
          >
            <div className="block-body" inert={editing || undefined}>
              {renderBlock(id, wide[i])}
            </div>
            {editing && (
              <>
                <button
                  className="block-shield"
                  aria-label={`${titleOf(id)}: seçenekler için dokun, taşımak için sürükle ya da ok tuşlarını kullan`}
                  onKeyDown={(e) => onKey(e, i)}
                  onClick={(e) => e.detail === 0 && onMenu(id)} // klavyeyle Enter/Bosluk; dokunus yukarida
                />
                {removable(id) && (
                <button
                    className="block-corner remove"
                    aria-label={`${titleOf(id)} kaldır`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => onRemove(id)}
                  >
                    <span aria-hidden="true" />
                  </button>
                )}
                {resizable(id) && (
                  <button
                    className="block-corner resize"
                    aria-label={`${titleOf(id)} ${size === 'small' ? 'genişlet' : 'daralt'}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => onResize(id)}
                  >
                    <ResizeIcon expand={size === 'small'} />
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Genislet (⇔) / daralt (⇥) isareti
const ResizeIcon = ({ expand }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {expand ? (
      <path d="M1.5 7h11M4 4.5 1.5 7 4 9.5M10 4.5 12.5 7 10 9.5" />
    ) : (
      <path d="M1 7h9M7.5 4.5 10 7 7.5 9.5M12.5 3.5v7" />
    )}
  </svg>
);

// Duzenleme modunun alt kismi: kutu ekle, tamamlananlar, varsayilana don
export function EditControls({ items, canAdd, showCompleted, onAdd, onShowCompleted, onReset }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
      {canAdd && (
        <button className="dashed-btn" onClick={onAdd}>
          + Kutu Ekle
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
      <button className="link" style={{ alignSelf: 'center', fontSize: 'var(--fs-16)', minHeight: 44, background: 'none', border: 0 }} onClick={onReset}>
        Varsayılan Düzene Dön
      </button>
    </div>
  );
}
