import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { haptic } from '../../core/haptic.js';

const HOLD_MS = 220; // dokunmatikte satiri kaldiran basili tutma (daha once kayarsa sayfa kaydirmasidir)
const SLOP = 8; // beklerken bu kadar kayarsa tutma sayilmaz
const EDGE = 90; // ekran kenarina bu kadar yaklasinca sayfa kendiliginden kayar
const DROP_MS = 180;
const SLIDE = `transform ${DROP_MS}ms ease`;

// Satiri solundan basili tutup surukleyerek siralama. Satirlar data-sort={id} tasir, hepsi ayni kapsayicidadir.
// Surukleme boyunca yalnizca transform degisir; sira, parmak kalkip satir yerine oturunca onMove(id, hedefId) ile degisir.
// Doner: start(olay, id, peers, onLift) -> tutma yerinin onPointerDown'i. peers: arasinda tasinabilecegi satirlarin id'leri.
export function useDragSort(onMove) {
  const save = useRef(onMove);
  save.current = onMove;
  const stop = useRef(null);
  useEffect(() => () => stop.current?.(), []); // ayrilirken acik dinleyici kalmasin

  return (e, id, peers, onLift) => {
    if (e.button > 0 || stop.current || peers.length < 2) return;
    const { pointerId, clientY: y0, clientX: x0 } = e;
    const own = e.currentTarget.closest('[data-sort]');
    const rows = [...own.parentElement.children].filter((r) => peers.includes(r.dataset.sort));
    const from = rows.indexOf(own);
    let boxes = null; // satir kalkinca olculur
    let to = from;
    let y = y0;
    let scroll0 = 0;
    let raf = 0;
    let timer = 0;

    const place = () => {
      const first = boxes[0].top - boxes[from].top;
      const last = boxes.at(-1).bottom - boxes[from].bottom;
      const dy = Math.min(last, Math.max(first, y - y0 + window.scrollY - scroll0));
      own.style.transform = `translateY(${dy}px)`;
      // Kenari komsusunun ortasini gecince onun yerini alir
      let next = from;
      while (next < rows.length - 1 && boxes[from].bottom + dy > (boxes[next + 1].top + boxes[next + 1].bottom) / 2) next++;
      if (next === from) while (next > 0 && boxes[from].top + dy < (boxes[next - 1].top + boxes[next - 1].bottom) / 2) next--;
      if (next === to) return;
      to = next;
      haptic('select');
      // Aradaki satirlar, tasinanin biraktigi yer kadar kayar
      const down = boxes[from].height + boxes[1].top - boxes[0].bottom;
      rows.forEach((r, i) => {
        if (r === own) return;
        const shift = i > from && i <= to ? -down : i < from && i >= to ? down : 0;
        r.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };
    const tick = () => {
      const v = y < EDGE ? (y - EDGE) / 6 : y > window.innerHeight - EDGE ? (y - window.innerHeight + EDGE) / 6 : 0;
      if (v) {
        window.scrollBy(0, v);
        place();
      }
      raf = requestAnimationFrame(tick);
    };
    const lift = () => {
      timer = 0;
      boxes = rows.map((r) => r.getBoundingClientRect());
      scroll0 = window.scrollY;
      rows.forEach((r) => r !== own && (r.style.transition = SLIDE));
      own.dataset.dragging = '';
      haptic('tap');
      onLift?.();
      raf = requestAnimationFrame(tick);
    };
    const move = (ev) => {
      if (ev.pointerId !== pointerId) return;
      if (boxes) {
        y = ev.clientY;
        place();
      } else if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > SLOP) clear();
    };
    const block = (ev) => boxes && ev.cancelable && ev.preventDefault(); // tasirken sayfa kaymasin
    const unlisten = () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('touchmove', block);
    };
    const clear = () => {
      unlisten();
      rows.forEach((r) => {
        r.style.transition = '';
        r.style.transform = '';
      });
      delete own.dataset.dragging;
      stop.current = null;
    };
    const settle = () => {
      unlisten();
      // Once yeni yerine oturur, sonra liste gercekten degisir: satir ziplamaz
      const dy = to > from ? boxes[to].bottom - boxes[from].bottom : boxes[to].top - boxes[from].top;
      own.style.transition = SLIDE;
      own.style.transform = `translateY(${dy}px)`;
      timer = setTimeout(() => {
        if (to !== from) flushSync(() => save.current(id, peers[to]));
        clear();
      }, DROP_MS);
    };
    const end = (ev) => {
      if (ev.pointerId !== pointerId) return;
      if (boxes) settle();
      else clear();
    };
    const cancel = (ev) => {
      if (ev.pointerId !== pointerId) return;
      to = from; // yarida kesildi: eski yerine doner
      if (boxes) settle();
      else clear();
    };

    stop.current = clear;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('touchmove', block, { passive: false });
    if (e.pointerType === 'mouse') {
      e.preventDefault(); // yazi secilmesin
      lift();
    } else timer = setTimeout(lift, HOLD_MS);
  };
}
