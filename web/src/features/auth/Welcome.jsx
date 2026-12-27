import { flushSync } from 'react-dom';
import { GlowBackground } from '../../ui/glass.jsx';

// Ekran eriyerek Bugun'e gecer; tarayici desteklemiyorsa dogrudan gecilir
function dissolve(go) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
  document.documentElement.classList.add('dissolve');
  return document
    .startViewTransition(async () => {
      flushSync(go);
      await new Promise((r) => setTimeout(r, 80)); // yonlendirme ve ilk cizim bitsin
    })
    .finished.finally(() => document.documentElement.classList.remove('dissolve'));
}

// Duvardaki ekranlar: uygulamanin kendi goruntuleri (uydurma veriyle cekildi), 375x812 orani
export const SCREENS = Object.values(import.meta.glob('./screens/*.webp', { eager: true, import: 'default' }));
const COLUMNS = [0, 1, 2].map((c) => SCREENS.filter((_, i) => i % 3 === c));

// Yalnizca ilk kayitta, kod dogrulandiktan sonra (giriste gosterilmez): arkada egik duran kucuk ekranlar yavasca kayar, altta "Başla"
export default function Welcome({ onStart }) {
  return (
    <div className="welcome">
      <GlowBackground flow />
      <div className="wl-fade" aria-hidden="true">
        <div className="wl-wall">
        {COLUMNS.map((list, c) => (
          <div key={c} className="wl-col">
            {[...list, ...list].map((src, i) => (
              <img key={i} src={src} alt="" width="375" height="812" />
            ))}
          </div>
        ))}
        </div>
      </div>
      <div className="wl-text">
        <h1 className="display">Halkan seni bekliyor.</h1>
        <p>Alışkanlıkların, odak süren ve arkadaşların tek yerde.</p>
        <button className="btn" autoFocus onClick={() => dissolve(onStart)}>
          Başla
        </button>
        <small>Alışkanlık · Odak · Arkadaş grupları</small>
      </div>
    </div>
  );
}
