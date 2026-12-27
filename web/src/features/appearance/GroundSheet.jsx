import { useEffect, useRef, useState } from 'react';
import { getFlowStyle, paintFlowThumbs, setFlowStyle } from '../../core/flowGlow.js';
import { GROUNDS } from '../../core/flowGrounds.js';
import { useTheme } from '../../core/theme.js';
import { Sheet } from '../../ui/components.jsx';

// Zeminin adi (Profil'deki satir icin)
export const groundLabel = () => GROUNDS.find((g) => g.id === getFlowStyle()).name;

// Cam temanin hareketli zeminini secme. Arkasi karartilmaz; secim hemen arka planda gorunur ve bu cihazda saklanir.
export default function GroundSheet({ onClose }) {
  const [style, setStyle] = useState(getFlowStyle);
  const thumbs = useRef({});
  const { dark } = useTheme(); // pencere acikken tema degisirse resimler de o temayla yeniden cizilir
  useEffect(() => paintFlowThumbs(thumbs.current), [dark]);
  return (
    <Sheet title="Arka plan animasyonu" action="Kapat" dim={false} onClose={onClose}>
      <div className="sub" style={{ marginTop: -8 }}>
        Cam kutuların arkasında akan deseni seç. Renkleri paletinden gelir.
      </div>
      <div className="palette-grid">
        {GROUNDS.map((g) => (
          <button
            key={g.id}
            className={`palette-item ${style === g.id ? 'on' : ''}`}
            aria-pressed={style === g.id}
            onClick={() => {
              setFlowStyle(g.id);
              setStyle(g.id);
            }}
          >
            <canvas ref={(el) => void (el ? (thumbs.current[g.id] = el) : delete thumbs.current[g.id])} className="ground-thumb" width="168" height="168" aria-hidden="true" />
            {g.name}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
