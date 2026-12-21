import { createContext, useContext } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { focusApi } from '../../core/api.js';
import { useAuth } from '../../core/AuthContext.jsx';
import { FOCUS_EVENT } from '../../core/events.js';
import { haptic } from '../../core/haptic.js';
import { play } from '../../core/sound.js';
import { useFocusTimer } from './useFocusTimer.js';

// Odak sayaci uygulama duzeyinde yasar (UI-15, UX-502): kullanici Odak sayfasindan cikinca da sure isler,
// sure dolunca seans hangi ekranda olunursa olsun biter ve kaydedilir. Odak sayfasi bu baglami okur.
const FocusContext = createContext(null);
export const useFocus = () => useContext(FocusContext);
export const FOCUS_PATH = '/odak-seansi';

export const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

export function FocusProvider({ children }) {
  const { user } = useAuth();
  // Kayit basarisiz olursa ozet ekraninda hata ve "Tekrar Dene" gorunur; ozet sayfasi olayla yenilenir
  const save = async (session) => {
    try {
      const { id } = await focusApi.log(session);
      timer.setResult({ id, error: '' });
    } catch (e) {
      timer.setResult({ error: e.message });
    }
    window.dispatchEvent(new Event(FOCUS_EVENT));
  };
  const timer = useFocusTimer(user.id, (session) => {
    haptic('alert'); // sure bitti
    play('bell');
    save(session);
  });
  return (
    <FocusContext.Provider value={{ timer, save }}>
      {children}
      <FocusPill timer={timer} />
    </FocusContext.Provider>
  );
}

// Odak sayfasi disinda suren ya da yeni biten seans ustte kucuk bir hap olarak gorunur; dokununca Odak'a doner
function FocusPill({ timer }) {
  const { pathname } = useLocation();
  const active = timer.status === 'running' || timer.status === 'paused';
  const unseen = timer.status === 'done' && !timer.result?.answer;
  if (pathname === FOCUS_PATH || (!active && !unseen)) return null;
  const text = unseen ? 'Odak seansın bitti' : `Odak · ${mmss(timer.remaining)}${timer.status === 'paused' ? ' · duraklatıldı' : ''}`;
  return (
    <Link to={FOCUS_PATH} className="focus-pill" aria-label={unseen ? 'Odak seansın bitti, özeti aç' : `Odak seansı sürüyor, ${mmss(timer.remaining)} kaldı`}>
      {text}
    </Link>
  );
}
