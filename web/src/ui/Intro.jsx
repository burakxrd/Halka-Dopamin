import { useEffect, useLayoutEffect, useState } from 'react';
import { refreshTheme } from '../core/theme.js';
import { GlowBackground } from './glass.jsx';

// Uygulama acilis animasyonu: iki zincir halkasi yukaridan ve asagidan gelip birbirine gecer, "h"nin kolu cizilir,
// logo hafifce buyuyerek kaybolur ve altindaki ekran ortaya cikar. Sureler theme.css "Acilis animasyonu" ile ayni.
// Uygulama her acildiginda bir kez oynar: isareti index.html'deki betik koyar (<html class="intro">), sayfa
// yenilenince tekrar etmez.
// Renkler temaya gore theme.css'teki --intro-* tokenlarindan gelir; cam efekti acikken arkada secilen arka plan animasyonu akar.
// Zemin animasyon boyunca bu ekranda kalir; kaybolurken alttaki ekrana gecer, logo onun ustunde soner (theme.css).
const SETTLE_MS = 1580; // son hareket (kolun cizilmesi) 1540'ta biter
const PLAY_MS = 2100;
const STILL_MS = 900; // hareketi azalt acikken logo hareketsiz durur
const LEAVE_MS = 340;

export const introPending = () => document.documentElement.classList.contains('intro');

// Alttaki halka usttekinin 278 birim asagisidir. Kaydirma transform ile yapilmaz: renk gecisi uc parcada da ayni yerden olculsun
const RING_TOP = 'M224 254a88 88 0 0 1 176 0V492a88 88 0 0 1 -176 0Z';
const RING_BOTTOM = 'M224 532a88 88 0 0 1 176 0V770a88 88 0 0 1 -176 0Z';
const INK = 'url(#intro-ink)';
// Halkalarin gectigi yerdeki bosluk: zemin renginde, oteki halkayla birlikte hareket eder
const GAP_RIGHT = 'M312 356A176 176 0 0 1 488 532V1000H312Z';
const GAP_LEFT = 'M312 668A176 176 0 0 1 136 492V0H312Z';

const Top = () => <path className="intro-top intro-line" d={RING_TOP} stroke={INK} />;
const Bottom = () => <path className="intro-bottom intro-line" d={RING_BOTTOM} stroke={INK} />;

// Birbirine gecen halkalar ve "h"nin kolu; oturumsuz acilis (IntroStory.jsx) da bunu kullanir
export const IntroMark = () => (
  <svg viewBox="176 118 672 788" aria-hidden="true">
    <defs>
      <linearGradient id="intro-ink" gradientUnits="userSpaceOnUse" x1="176" y1="118" x2="848" y2="906">
        <stop className="intro-ink-1" offset="0" />
        <stop className="intro-ink-2" offset="1" />
      </linearGradient>
      {/* Iki yari 2 birim ust uste biner; ortada ince cizgi kalmasin */}
      <clipPath id="intro-right"><rect x="310" y="-4000" width="400" height="9000" /></clipPath>
      <clipPath id="intro-left"><rect x="0" y="-4000" width="314" height="9000" /></clipPath>
    </defs>
    <g className="intro-mark">
      {/* Sagda alt halka onde, solda ust halka onde: halkalar boylece ic ice gecer */}
      <g className="intro-half" clipPath="url(#intro-right)">
        <Top />
        <path className="intro-bottom intro-gap" d={GAP_RIGHT} />
        <Bottom />
      </g>
      <g className="intro-half" clipPath="url(#intro-left)">
        <Bottom />
        <path className="intro-top intro-gap" d={GAP_LEFT} />
        <Top />
      </g>
      <path className="intro-arm intro-line" d="M400 718A200 200 0 0 1 800 718V858" stroke={INK} pathLength="1" />
    </g>
  </svg>
);

// ready: oturum belli oldu. onSettled: hareket bitti, logo duruyor. onLeave: altindaki ekran gorunmeye basliyor, onDone: animasyon bitti
export default function Intro({ ready, onSettled, onLeave, onDone }) {
  const [played, setPlayed] = useState(false);
  const leaving = played && ready;

  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const settle = setTimeout(onSettled, still ? 0 : SETTLE_MS);
    const play = setTimeout(() => setPlayed(true), still ? STILL_MS : PLAY_MS);
    return () => {
      clearTimeout(settle);
      clearTimeout(play);
    };
  }, [onSettled]);
  // Boyamadan once: zemin alttaki ekrana gecerken arada zeminsiz bir kare gorunmesin
  useLayoutEffect(() => {
    if (!leaving) return undefined;
    document.documentElement.classList.remove('intro');
    refreshTheme();
    onLeave();
    const id = setTimeout(onDone, LEAVE_MS);
    return () => clearTimeout(id);
  }, [leaving, onLeave, onDone]);

  return (
    <div className={`intro-screen ${leaving ? 'leaving' : ''}`} role="status" aria-label="Halka açılıyor">
      <GlowBackground flow={!leaving} cover />
      <IntroMark />
    </div>
  );
}
