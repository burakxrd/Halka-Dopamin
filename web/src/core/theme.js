// Tema tercihi: 'system' | 'light' | 'dark'. Sayfadaki asil tema <html data-theme="light|dark"> ile belirlenir.
// Ilk boyamadan once ayni mantik index.html icindeki kucuk script ile de uygulanir (parlama olmasin diye).
// Hic secim yapilmadiysa uygulama telefonun temasina uyar (sistem); kullanici Profil > Görünüm'den degistirir.
// Cam efekti ayri bir anahtar: <html data-glass="on">. Yoksa duz tema: acik gri zeminde beyaz kutular / siyah (theme.css).
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { flowEdgeColor } from './flowGlow.js';

const KEY = 'halka.theme';
const GLASS_KEY = 'halka.glass'; // hesaptaki tercihin kopyasi, ilk boyama icin
const media = window.matchMedia('(prefers-color-scheme: dark)');

export const DEFAULT_THEME = 'system';
export const getThemePref = () => localStorage.getItem(KEY) || DEFAULT_THEME;

const listeners = new Set(); // tema degisince yenilenecek ekranlar
let inverseTop = false; // giris ekrani acik: duz temada ust kismi temanin tersi renkte (auth.css)

function apply(pref) {
  const dark = pref === 'dark' || (pref === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const glass = document.documentElement.dataset.glass === 'on';
  const intro = document.documentElement.classList.contains('intro'); // animasyonun zemini duz koyu temada tam siyah degil (theme.css --intro-bg)
  const story = intro && document.documentElement.classList.contains('story') && !dark && !glass; // acik duz temada oturumsuz acilis siyah zeminde (introStory.css)
  const color = story ? '#111114' : inverseTop && !glass && !intro ? (dark ? '#ffffff' : '#111114') : glass ? (dark ? '#060a14' : '#eef3f8') : dark ? (intro ? '#0e0e10' : '#000000') : '#f0f0f4';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    // Kivrimli zemin aciksa durum cubugu onun ust kenar renginde kalir (core/flowGlow.js); tema rengi geri donus icin saklanir
    if (flowEdgeColor()) meta.dataset.base = color;
    else meta.setAttribute('content', color);
  }
  listeners.forEach((l) => l());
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

// Tercih ve ekrandaki tema; telefonun temasi degisince de yenilenir
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export function useTheme() {
  const pref = useSyncExternalStore(subscribe, getThemePref);
  const dark = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === 'dark');
  return { pref, dark };
}

// Butun ekranin renkleri yumusakca gecsin (tema, cam). Dugmeler ayri katmanda kalir: kayarken iz birakmaz.
// Tarayici desteklemiyorsa ya da hareketi azaltma aciksa degisiklik aninda olur.
let fade = null;
export function fadeScreen(change) {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  // Acik pencere varken gecis yok: gecis ekranin goruntusuyle yapilir, iPhone o goruntude bulanik cami cizmez ve
  // alttaki sayfa pencerenin icinden gorunur; ayri katmandaki dugmeler de pencerenin ustune cikar
  if (document.querySelector('.sheet-layer')) return change();
  // Alt menunun altina giren dugme ayri katmana alinmaz, yoksa gecis boyunca menunun ustunde gorunur
  const limit = document.querySelector('.glass-tabbar')?.getBoundingClientRect().top ?? window.innerHeight;
  const layered = [...document.querySelectorAll('.glass-switch')].filter((el) => el.getBoundingClientRect().bottom < limit);
  layered.forEach((el, i) => (el.style.viewTransitionName = `glass-switch-${i}`));
  const current = document.startViewTransition(() => flushSync(change));
  fade = current;
  current.ready.catch(() => {}); // ust uste dokununca onceki gecis yarida kesilir; degisiklik yine uygulanir
  current.finished.finally(() => {
    if (fade === current) layered.forEach((el) => (el.style.viewTransitionName = ''));
  });
}

// "Sistem" seciliyken isletim sistemi temasi degisirse aninda uy
media.addEventListener('change', () => apply(getThemePref()));
apply(getThemePref());
