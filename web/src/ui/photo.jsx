import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Sf } from './sf.jsx';

// Profil fotografi: tam ekran goruntuleyici ve kirpma ekrani

export const PHOTO_PX = 512; // kaydedilen fotografin kenari (buyuk gorunumde bulanik durmasin)
const MAX_ZOOM = 4;

// Escape ile kapatma
function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
}

// Paylasim fotografi: en uzun kenar maxSide olacak sekilde kucultulur, sinira sigana kadar kalite dusurulur
export async function shrinkImage(file, { maxSide = 1080, maxLength = 480_000 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const el = new Image();
    el.src = url;
    await el.decode();
    const k = Math.min(1, maxSide / Math.max(el.naturalWidth, el.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(el.naturalWidth * k);
    canvas.height = Math.round(el.naturalHeight * k);
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(el, 0, 0, canvas.width, canvas.height);
    let out = '';
    for (const q of [0.82, 0.7, 0.55, 0.4]) {
      out = canvas.toDataURL('image/jpeg', q);
      if (out.length <= maxLength) break;
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Fotografa dokununca buyuk hali. rect: paylasim fotografi (kirpilmadan, tam hali)
export function PhotoViewer({ src, name, label = 'profil fotoğrafı', rect = false, onClose }) {
  useEscape(onClose);
  // Portal: kart icinde acilsa da en ustte (bkz. Sheet)
  return createPortal(
    <div className="photo-layer" role="dialog" aria-label={`${name} ${label}`}>
      <button className="photo-scrim" aria-label="Kapat" onClick={onClose} />
      <div className={`photo-view ${rect ? 'rect' : ''}`}>
        <img src={src} alt={`${name} ${label}`} />
        <b>{name}</b>
      </div>
      <button className="photo-close" aria-label="Kapat" onClick={onClose}>
        <span aria-hidden="true">×</span>
      </button>
    </div>,
    document.body,
  );
}

// Secilen dosyayi kirpma: parmakla kaydir, iki parmakla ya da kaydiriciyla buyut
export function PhotoCropper({ file, onCancel, onSave, busy }) {
  useEscape(onCancel);
  const [img, setImg] = useState(null); // { el, w, h, url }
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const stageRef = useRef(null);
  const [stage, setStage] = useState(300);
  const pointers = useRef(new Map());
  const gesture = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.src = url;
    el.decode()
      .then(() => setImg({ el, w: el.naturalWidth, h: el.naturalHeight, url }))
      .catch(() => setError(true));
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const measure = () => stageRef.current && setStage(stageRef.current.clientWidth);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [img]);

  // Resim cerceveyi her zaman doldurur (bos kenar kalmaz)
  const base = img ? stage / Math.min(img.w, img.h) : 1;
  const s = base * zoom;
  const clamp = (o, z = zoom) => {
    if (!img) return o;
    const k = base * z;
    const mx = Math.max(0, (img.w * k - stage) / 2);
    const my = Math.max(0, (img.h * k - stage) / 2);
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) };
  };
  const setZoomTo = (z) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, z));
    setZoom(next);
    setOff((o) => clamp({ x: (o.x * next) / zoom, y: (o.y * next) / zoom }, next));
  };

  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    startGesture();
  };
  const startGesture = () => {
    const pts = [...pointers.current.values()];
    gesture.current = { pts, off, zoom, dist: pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0 };
  };
  const move = (e) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const pts = [...pointers.current.values()];
    if (pts.length > 1 && g.dist) {
      const z = Math.min(MAX_ZOOM, Math.max(1, (g.zoom * Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)) / g.dist));
      setZoom(z);
      setOff(clamp({ x: (g.off.x * z) / g.zoom, y: (g.off.y * z) / g.zoom }, z));
    } else if (pts.length === 1 && g.pts.length === 1) {
      setOff(clamp({ x: g.off.x + pts[0].x - g.pts[0].x, y: g.off.y + pts[0].y - g.pts[0].y }));
    }
  };
  const up = (e) => {
    pointers.current.delete(e.pointerId);
    gesture.current = null;
    if (pointers.current.size) startGesture();
  };
  // Bilgisayarda: tekerlek buyutur, ok tuslari kaydirir
  const onWheel = (e) => setZoomTo(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  const onKey = (e) => {
    const d = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
    if (d) {
      e.preventDefault();
      setOff((o) => clamp({ x: o.x + d[0], y: o.y + d[1] }));
    } else if (e.key === '+' || e.key === '=') setZoomTo(zoom * 1.1);
    else if (e.key === '-') setZoomTo(zoom / 1.1);
  };

  const save = () => {
    const side = stage / s; // cercevenin resimdeki karsiligi
    const sx = (img.w * s - stage) / 2 / s - off.x / s;
    const sy = (img.h * s - stage) / 2 / s - off.y / s;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PHOTO_PX;
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img.el, sx, sy, side, side, 0, 0, PHOTO_PX, PHOTO_PX);
    onSave(canvas.toDataURL('image/jpeg', 0.85));
  };

  return (
    <div className="photo-layer crop" role="dialog" aria-label="Fotoğrafı kırp">
      <div className="crop-bar">
        <button className="nav-btn" onClick={onCancel}>
          Vazgeç
        </button>
        <b>Fotoğrafı Kırp</b>
        <button className="nav-btn" style={{ fontWeight: 700 }} disabled={!img || busy} onClick={save}>
          Kaydet
        </button>
      </div>
      {error ? (
        <div className="sub" style={{ color: '#fff', textAlign: 'center', marginTop: 80 }}>
          Bu fotoğraf açılamadı. Başka bir fotoğraf dene.
        </div>
      ) : (
        <>
          <div
            ref={stageRef}
            className="crop-stage"
            tabIndex={0}
            aria-label="Fotoğrafı sürükleyerek yerleştir, iki parmakla büyüt. Ok tuşları kaydırır, artı ve eksi büyütür."
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onWheel={onWheel}
            onKeyDown={onKey}
          >
            {img && (
              <img
                src={img.url}
                alt=""
                draggable={false}
                style={{
                  width: img.w * s,
                  height: img.h * s,
                  left: stage / 2 - (img.w * s) / 2 + off.x,
                  top: stage / 2 - (img.h * s) / 2 + off.y,
                }}
              />
            )}
            <span className="crop-mask" aria-hidden="true" />
          </div>
          <label className="crop-zoom">
            <Sf name="magnifyingglass" size={16} />
            <input type="range" min="1" max={MAX_ZOOM} step="0.01" value={zoom} aria-label="Yakınlaştır" onChange={(e) => setZoomTo(Number(e.target.value))} />
          </label>
          <div className="small" style={{ color: 'rgba(255,255,255,.7)', textAlign: 'center' }}>
            Sürükleyerek yerleştir, iki parmakla büyüt
          </div>
        </>
      )}
    </div>
  );
}
