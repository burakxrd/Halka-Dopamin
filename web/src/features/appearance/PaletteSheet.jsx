import { useEffect, useRef, useState } from 'react';
import { usePrefs } from '../../core/PrefsContext.jsx';
import {
  DEFAULT_PALETTE,
  LIGHT_RANGE,
  PALETTES,
  SAT_RANGE,
  applyGlow,
  customColors,
  customFrom,
  harmonyHues,
  hsl,
  lightnessFor,
  randomHues,
} from '../../core/glow.js';
import { Sheet } from '../../ui/components.jsx';

const SAVE_DELAY = 600; // kaydirirken her adimda hesaba istek gitmesin
const RAINBOW = 'linear-gradient(90deg, hsl(0 90% 60%), hsl(60 90% 55%), hsl(120 80% 50%), hsl(180 85% 50%), hsl(240 85% 62%), hsl(300 85% 60%), hsl(360 90% 60%))';

const currentTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

// Palet adi (Profil'deki satir icin)
export const paletteLabel = (prefs) =>
  prefs.glowPalette === 'custom' ? 'Özel' : (PALETTES.find((p) => p.id === prefs.glowPalette) ?? PALETTES[0]).name;

// Arka plan isiklarini secme: hazir paletler ya da dort isigin tonu, canlilik ve parlaklik.
// Arkasi karartilmaz; her degisiklik anında arka plana yansir, hesaba kisa bir gecikmeyle yazilir.
export default function PaletteSheet({ onClose }) {
  const { prefs, update } = usePrefs();
  const theme = currentTheme();
  const [draft, setDraft] = useState(() => ({ glowPalette: prefs.glowPalette ?? DEFAULT_PALETTE, glowCustom: prefs.glowCustom ?? null }));
  const [tab, setTab] = useState(draft.glowPalette === 'custom' ? 'custom' : 'preset');
  const [sel, setSel] = useState(0); // ozel sekmede secili isik
  const pending = useRef(null); // { timer, value }

  const flush = () => {
    if (!pending.current) return;
    clearTimeout(pending.current.timer);
    update(pending.current.value);
    pending.current = null;
  };
  const change = (next) => {
    setDraft(next);
    applyGlow(next);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { value: next, timer: setTimeout(flush, SAVE_DELAY) };
  };
  // Hazir palet secilince ozel ayar birakilir (Ozel sekmesi o paletten baslar).
  // Pencere baska yoldan kapansa da (ör. "Bitti") son degisiklik kaybolmasin
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => flush, []);

  const custom = draft.glowCustom ?? customFrom(draft.glowPalette, theme);
  const setCustom = (patch) => change({ glowPalette: 'custom', glowCustom: { ...custom, ...patch } });
  const openCustom = () => {
    setTab('custom');
    if (draft.glowPalette !== 'custom') setCustom({});
  };

  const colors = customColors(custom, theme);
  const hue = custom.hues[sel];
  const [lo, hi] = LIGHT_RANGE[theme];
  const L = lightnessFor(custom.light, theme);
  const setHue = (h) => setCustom({ hues: custom.hues.map((x, i) => (i === sel ? h : x)) });
  const setLight = (l) => setCustom({ light: Math.round(((l - lo) / (hi - lo)) * 100) });
  // Uyumlu: secili isik tonunu korur, digerlerine +30, -30, +60
  const harmonize = () => {
    const hs = harmonyHues(hue);
    const others = hs.slice(1);
    setCustom({ hues: custom.hues.map((_, i) => (i === sel ? hue : others.shift())) });
  };

  const done = () => {
    flush();
    onClose();
  };

  return (
    <Sheet title="Arka plan paleti" action="Kapat" dim={false} onClose={done}>
      <div className="sub" style={{ marginTop: -8 }}>
        Cam kutuların arkasındaki ışıkları seç.
      </div>
      <div className="segmented" role="tablist" aria-label="Palet türü">
        <button role="tab" aria-selected={tab === 'preset'} aria-pressed={tab === 'preset'} onClick={() => setTab('preset')}>
          Hazır
        </button>
        <button role="tab" aria-selected={tab === 'custom'} aria-pressed={tab === 'custom'} onClick={openCustom}>
          Özel
        </button>
      </div>

      {tab === 'preset' ? (
        <div className="palette-grid" role="radiogroup" aria-label="Hazır paletler">
          {PALETTES.map((p) => {
            const c = p[theme];
            const on = draft.glowPalette === p.id;
            return (
              <button key={p.id} role="radio" aria-checked={on} className={`palette-item ${on ? 'on' : ''}`} onClick={() => change({ glowPalette: p.id, glowCustom: null })}>
                <span className="palette-dot" style={{ background: `conic-gradient(${c.join(', ')}, ${c[0]})` }} aria-hidden="true" />
                <span>{p.name}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="palette-custom">
          <div className="swatches" role="radiogroup" aria-label="Işıklar">
            {colors.map((c, i) => (
              <button key={i} role="radio" aria-checked={sel === i} aria-label={`${i + 1}. ışık`} className={`swatch ${sel === i ? 'on' : ''}`} style={{ background: c }} onClick={() => setSel(i)} />
            ))}
          </div>

          <label className="slider-row">
            <span className="slider-head">
              <span>Renk tonu</span>
              <b>{hue}°</b>
            </span>
            <input type="range" className="pslider" min="0" max="359" value={hue} aria-label="Seçili ışığın renk tonu" style={{ '--ptrack': RAINBOW }} onChange={(e) => setHue(Number(e.target.value))} />
          </label>
          <label className="slider-row">
            <span className="slider-head">
              <span>Canlılık</span>
              <b>%{custom.sat}</b>
            </span>
            <input
              type="range"
              className="pslider"
              min={SAT_RANGE[0]}
              max={SAT_RANGE[1]}
              value={custom.sat}
              aria-label="Dört ışığın canlılığı"
              style={{ '--ptrack': `linear-gradient(90deg, ${hsl(hue, SAT_RANGE[0], L)}, ${hsl(hue, SAT_RANGE[1], L)})` }}
              onChange={(e) => setCustom({ sat: Number(e.target.value) })}
            />
          </label>
          <label className="slider-row">
            <span className="slider-head">
              <span>Parlaklık</span>
              <b>%{L}</b>
            </span>
            <input
              type="range"
              className="pslider"
              min={lo}
              max={hi}
              value={L}
              aria-label="Dört ışığın parlaklığı"
              style={{ '--ptrack': `linear-gradient(90deg, ${hsl(hue, custom.sat, lo)}, ${hsl(hue, custom.sat, hi)})` }}
              onChange={(e) => setLight(Number(e.target.value))}
            />
          </label>

          <div className="palette-actions">
            <button className="btn btn-glass" onClick={() => setCustom({ hues: randomHues() })}>
              Rastgele karıştır
            </button>
            <button className="btn btn-glass" onClick={harmonize}>
              Uyumlu yap
            </button>
          </div>
        </div>
      )}

      <button className="grad-btn" style={{ justifyContent: 'center' }} onClick={done}>
        Tamam
      </button>
    </Sheet>
  );
}
