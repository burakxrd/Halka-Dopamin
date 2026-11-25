// Tema tercihi: 'system' | 'light' | 'dark'. Sayfadaki asil tema <html data-theme="light|dark"> ile belirlenir.
// Ilk boyamadan once ayni mantik index.html icindeki kucuk script ile de uygulanir (parlama olmasin diye).
const KEY = 'halka.theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');

export const getThemePref = () => localStorage.getItem(KEY) || 'system';

function apply(pref) {
  const dark = pref === 'dark' || (pref === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f2f2f7');
}

export function setThemePref(pref) {
  localStorage.setItem(KEY, pref);
  apply(pref);
}

// "Sistem" seciliyken isletim sistemi temasi degisirse aninda uy
media.addEventListener('change', () => apply(getThemePref()));
apply(getThemePref());
