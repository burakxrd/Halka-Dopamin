import { useEffect, useState } from 'react';
import { refreshTheme } from '../core/theme.js';
import { GlowBackground } from './glass.jsx';
import { IntroMark } from './Intro.jsx';
import './introStory.css';

// Oturumsuz acilisin hikayesi: kisa acilistaki (Intro.jsx) halkalar birbirine gecer, logo kuculur ve isim belirir,
// sonra ust halkanin icinden gecilir ve giris ekrani acilir. Oturum acikken kisa acilis (Intro.jsx) oynar.
// Dokununca hemen gecilir. Sureler introStory.css ile ayni.
const ZOOM_MS = 3300; // isim kaybolur, halkanin icine girilir
const LEAVE_MS = 4150; // ekranda yalnizca zemin kalir: altta giris ekrani kurulur
const FADE_MS = 300;

export default function IntroStory({ onLeave, onDone }) {
  const [phase, setPhase] = useState('play'); // play | zoom | leave

  useEffect(() => {
    // Giris basligi bu yazi tipiyle gelir (o ve s harfleri ayri dosyalarda): animasyon surerken insin, baslik sonradan degismesin.
    // Inmezse yedek yazi tipi gorunur, bu yuzden hata yok sayilir
    document.fonts?.load("italic 700 1em 'Playfair Display'", 'oş').catch(() => {});
  }, []);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const id = setTimeout(() => setPhase('leave'), 900); // hareketsiz logo ve isim
      return () => clearTimeout(id);
    }
    const zoom = setTimeout(() => setPhase((p) => (p === 'play' ? 'zoom' : p)), ZOOM_MS);
    const leave = setTimeout(() => setPhase('leave'), LEAVE_MS);
    return () => {
      clearTimeout(zoom);
      clearTimeout(leave);
    };
  }, []);
  useEffect(() => {
    if (phase !== 'leave') return undefined;
    document.documentElement.classList.remove('intro'); // 'story' giris sayfasi gelince kalkar (theme.js useInverseTop): arada acik zemin parlamasin
    refreshTheme();
    onLeave();
    const id = setTimeout(onDone, FADE_MS);
    return () => clearTimeout(id);
  }, [phase, onLeave, onDone]);

  return (
    <div className="story-screen" data-phase={phase} role="status" aria-label="Halka açılıyor" onClick={() => setPhase('leave')}>
      <GlowBackground flow cover />
      <div className="story-mark">
        <IntroMark />
      </div>
      <div className="story-words">
        <div className="story-name display">halka</div>
        <div className="story-slogan">İyi alışkanlıklar kazan, telefonda daha az vakit geçir.</div>
      </div>
    </div>
  );
}
