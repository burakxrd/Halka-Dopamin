import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sheet } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ICONS, isCounter, isShield, isSuccess, todaySubtitle } from '../habits/habitMeta.js';
import { progressOf } from './todayBlocks.jsx';
import { ProgressRing } from '../../ui/glass.jsx';
import { haptic } from '../../core/haptic.js';

// Halka ortasindaki yuzde (yer darsa yalnizca sayi)
const pctLabel = (v) => `${Math.round(v * 100)}`;
const LONG_PRESS_MS = 450;
const SWIPE_START = 10; // yatayda bu kadar kayinca kaydirma baslar (once dikey kayarsa sayfa kayar)
const SWIPE_LEFT = 92; // acik kalinca: solda Arsivle
const SWIPE_RIGHT = 164; // acik kalinca: sagda Diger ve Sil
const SWIPE_FULL = 230; // bu kadar kaydirip birakinca kenardaki dugme dogrudan calisir
const SWIPE_GAP = 8; // satir ile dugmeler arasi

// ---- Aliskanlik satiri: ikon kutusu + ad + alt yazi + ilerleme halkasi ----
// Halkaya dokun: adim kadar ilerle; sayili aliskanlik hedefi asinca da saymaya devam eder, digerleri
// tamamsa sifirlanir ("Geri al" ile). Ada dokunmak ya da satira uzun basmak secenekleri acar.
export function HabitRow({ h, menuOpen, onMenu, onTap, onLong, onSwiped, onFull, onMini, onValue, onReset, onGrab, onArchive, onDelete, chained }) {
  const done = isSuccess(h.log);
  const counter = isCounter(h);
  const value = progressOf(h);
  const press = useRef({ timer: null, fired: false, at: 0 });
  const tapLabel = counter
    ? `${h.name}, ${h.log?.value ?? 0} / ${h.target}${done ? ', tamamlandı' : ''}, ilerlet`
    : done
      ? `${h.name} tamamlandı, sıfırla`
      : isShield(h)
        ? `${h.name}: bugün başardım`
        : `${h.name} tamamla`;
  const down = (e) => {
    press.current.fired = false;
    press.current.at = e.timeStamp;
    clearTimeout(press.current.timer);
    press.current.timer = setTimeout(() => {
      press.current.fired = true;
      haptic('tap');
      onLong();
    }, LONG_PRESS_MS);
  };
  const up = () => clearTimeout(press.current.timer);
  // Uzun basis zaten islendiyse parmak kalkinca gelen tiklama yok sayilir
  const click = (action) => (e) => {
    if (press.current.fired) press.current.fired = false;
    // Telefon takilip zamanlayici gec kalsa da uzun basis, isaretleme sayilmaz (klavyede detail 0)
    else if (e.detail !== 0 && e.timeStamp - press.current.at >= LONG_PRESS_MS) onLong();
    else action();
  };
  // Saga kaydirinca solda "Arsivle", sola kaydirinca sagda "Diger" ve "Sil" acilir ve acik kalir.
  // Sonuna kadar kaydirip birakinca dis kenardaki dugme calisir (arsivle / silme onayi).
  // Dikey hareket sayfanin kaydirmasidir; yatay baslayan hareket uzun basisi iptal eder.
  const swipe = useRef(null);
  const row = useRef(null);
  const [dx, setDx] = useState(0); // satirin o anki kaymasi: + saga, - sola
  const [swiping, setSwiping] = useState(false);
  const open = dx !== 0 && !swiping;
  const full = Math.abs(dx) >= SWIPE_FULL;
  const swipeDown = (e) => {
    swipe.current = { x: e.clientX, y: e.clientY, base: dx, dx, on: false, off: false };
    if (!dx) return;
    up(); // acik satira dokunmak yalnizca kapatir
    press.current.fired = true;
  };
  const swipeMove = (e) => {
    const s = swipe.current;
    if (!s || s.off) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(my) > SWIPE_START && Math.abs(my) > Math.abs(mx)) s.off = true;
      else if (Math.abs(mx) > SWIPE_START) {
        s.on = true;
        setSwiping(true);
        up(); // uzun basis acilmasin
        press.current.fired = true; // parmak kalkinca gelen tiklama yok sayilir
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
      if (!s.on) return;
    }
    const next = s.base + mx;
    if (Math.abs(next) >= SWIPE_FULL && Math.abs(s.dx) < SWIPE_FULL) haptic('tap');
    s.dx = next;
    setDx(next);
  };
  const swipeEnd = (e) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    setSwiping(false);
    if (!s.on) {
      if (s.base) setDx(0);
      return;
    }
    const width = s.dx > 0 ? SWIPE_LEFT : SWIPE_RIGHT;
    // Acmak icin ucte biri yeter; acikken geri itince ayni pay kadar kapanir
    const opened = Math.abs(s.dx) > (s.base ? width * 0.67 : width * 0.33);
    if (e.type === 'pointercancel' || !opened) return setDx(0);
    onSwiped();
    if (Math.abs(s.dx) < SWIPE_FULL) return setDx(s.dx > 0 ? SWIPE_LEFT : -SWIPE_RIGHT);
    setDx(0);
    if (s.dx > 0) onArchive();
    else onDelete();
  };
  const act = (action) => () => {
    setDx(0);
    action();
  };
  // Baska yere dokununca ya da sayfa kayinca kapanir
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'scroll' || !row.current?.contains(e.target)) setDx(0);
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('scroll', close, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('scroll', close);
    };
  }, [open]);
  const pressProps = {
    onPointerDown: down,
    onPointerUp: up,
    onPointerLeave: up,
    onPointerCancel: up,
    onContextMenu: (e) => e.preventDefault(),
  };

  return (
    <>
      <div ref={row} data-sort={h.id} className={`ghabit-swipe ${swiping ? 'swiping' : ''}`}>
        {dx > 0 && (
          <div className={`ghabit-acts left ${full ? 'full' : ''}`} style={{ width: Math.max(0, dx - SWIPE_GAP) }}>
            <button className="archive" onClick={act(onArchive)} aria-label={`${h.name}: arşivle`}>
              <Sf name="archivebox" size={20} stroke={2} />
              Arşivle
            </button>
          </div>
        )}
        {dx < 0 && (
          <div className={`ghabit-acts right ${full ? 'full' : ''}`} style={{ width: Math.max(0, -dx - SWIPE_GAP) }}>
            <button className="more" onClick={act(onMenu)} aria-label={`${h.name}: diğer seçenekler`} aria-haspopup="dialog">
              <Sf name="ellipsis" size={20} stroke={3.4} />
              Diğer
            </button>
            <button className="del" onClick={act(onDelete)} aria-label={`${h.name}: sil`} aria-haspopup="dialog">
              <Sf name="trash" size={20} stroke={2} />
              Sil
            </button>
          </div>
        )}
      <div
        className={`ghabit ${done ? 'done' : ''}`}
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
        onPointerDown={swipeDown}
        onPointerMove={swipeMove}
        onPointerUp={swipeEnd}
        onPointerCancel={swipeEnd}
      >
        {/* Solundan basili tutup surukleyince siralanir; kalkinca yana kaydirma iptal olur */}
        <span className="ic-box grab" onPointerDown={(e) => onGrab(e, () => { swipe.current = null; setDx(0); })} onContextMenu={(e) => e.preventDefault()}>
          <Sf name={ICONS[h.icon]} size={20} />
        </span>
        <button className="txt" onClick={click(onMenu)} {...pressProps} aria-label={`${h.name} seçenekleri`}>
          <b>{h.name}</b>
          <span>{done && !counter ? 'tamamlandı' : todaySubtitle(h, h.log)}{h.log?.queued ? ' · gönderilecek' : ''}</span>
        </button>
        <button className="tap" onClick={click(onTap)} {...pressProps} aria-label={tapLabel}>
          <ProgressRing value={value} size={40} stroke={5}>
            {done ? <Sf name="checkmark" size={16} stroke={3} className="ring-tick" /> : counter ? <span className="ring-num">{pctLabel(value)}</span> : null}
          </ProgressRing>
        </button>
      </div>
      </div>
      {menuOpen && (
        // Alttan acilan pencere: satirin yanindaki menu alttaki kutularin arkasinda kaliyordu
        <Sheet title={h.name} action="Vazgeç" onClose={onMenu}>
          <div className="list-card" style={{ background: 'var(--field)' }}>
            <button className="list-row" onClick={onFull}>
              <b>Yaptım</b>
            </button>
            {h.kind === 'build' && (
              <button className="list-row" onClick={onMini}>
                Kolay Halini Yaptım
              </button>
            )}
            {counter && (
              <button className="list-row" onClick={onValue}>
                Miktarı Gir
              </button>
            )}
            {(done || (counter && h.log?.value > 0)) && (
              <button className="list-row" onClick={onReset}>
                Sıfırla
              </button>
            )}
            <Link className="list-row" to={`/aliskanlik/${h.id}`} state={{ from: 'today' }}>
              Takvim ve Seri
            </Link>
            <Link className="list-row" to={`/aliskanlik/${h.id}/duzenle`}>
              Düzenle
            </Link>
            <button className="list-row" onClick={onArchive}>
              Arşivle
            </button>
            <button className="list-row" style={{ color: 'var(--red-text)' }} onClick={onDelete}>
              Sil
            </button>
          </div>
        </Sheet>
      )}
      {chained && <div className="chain-link" aria-hidden="true" />}
    </>
  );
}
