// Tema tercihi: 'system' | 'light' | 'dark'. Sayfadaki asil tema <html data-theme="light|dark"> ile belirlenir.
// Ilk boyamadan once ayni mantik index.html icindeki kucuk script ile de uygulanir (parlama olmasin diye).
// Hic secim yapilmadiysa uygulama telefonun temasina uyar (sistem); kullanici Profil > Görünüm'den degistirir.
// Cam efekti ayri bir anahtar: <html data-glass="on">. Yoksa duz tema: acik gri zeminde beyaz kutular / siyah (theme.css).
import { useLayoutEffect } from 'react';

const KEY = 'halka.theme';
const GLASS_KEY = 'halka.glass'; // hesaptaki tercihin kopyasi, ilk boyama icin
const media = window.matchMedia('(prefers-color-scheme: dark)');

export const DEFAULT_THEME = 'system';
export const getThemePref = () => localStorage.getItem(KEY) || DEFAULT_THEME;

let inverseTop = false; // giris ekrani acik: duz temada ust kismi temanin tersi renkte (auth.css)

function apply(pref) {
  const dark = pref === 'dark' || (pref === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const glass = document.documentElement.dataset.glass === 'on';
  const intro = document.documentElement.classList.contains('intro'); // animasyonun zemini duz koyu temada tam siyah degil (theme.css --intro-bg)
  const story = intro && document.documentElement.classList.contains('story') && !dark && !glass; // acik duz temada oturumsuz acilis siyah zeminde (introStory.css)
  const color = story ? '#111114' : inverseTop && !glass && !intro ? (dark ? '#ffffff' : '#111114') : glass ? (dark ? '#060a14' : '#eef3f8') : dark ? (intro ? '#0e0e10' : '#000000') : '#f0f0f4';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

export const refreshTheme = () => apply(getThemePref());

// Durum cubugu giris ekraninin ust kismiyla ayni renkte olsun
export function useInverseTop(on) {
  useLayoutEffect(() => {
    inverseTop = on;
    document.documentElement.classList.remove('story');
    refreshTheme();
    return () => {
      inverseTop = false;
      refreshTheme();
    };
  }, [on]);
}

export function setThemePref(pref) {
  localStorage.setItem(KEY, pref);
  apply(pref);
}

export function applyGlass(on) {
  localStorage.setItem(GLASS_KEY, on ? '1' : '0');
  if (on) document.documentElement.dataset.glass = 'on';
  else delete document.documentElement.dataset.glass;
  apply(getThemePref());
}

// "Sistem" seciliyken isletim sistemi temasi degisirse aninda uy
media.addEventListener('change', () => apply(getThemePref()));
apply(getThemePref());
