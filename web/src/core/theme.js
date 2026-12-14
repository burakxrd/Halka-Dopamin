// Tema tercihi: 'system' | 'light' | 'dark'. Sayfadaki asil tema <html data-theme="light|dark"> ile belirlenir.
// Ilk boyamadan once ayni mantik index.html icindeki kucuk script ile de uygulanir (parlama olmasin diye).
// Hic secim yapilmadiysa uygulama telefonun temasina uyar (sistem); kullanici Profil > Görünüm'den degistirir.
const KEY = 'halka.theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');

export const DEFAULT_THEME = 'system';
export const getThemePref = () => localStorage.getItem(KEY) || DEFAULT_THEME;

function apply(pref) {
  const dark = pref === 'dark' || (pref === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#060a14' : '#eef3f8');
}

export function setThemePref(pref) {
  localStorage.setItem(KEY, pref);
  apply(pref);
}

// "Sistem" seciliyken isletim sistemi temasi degisirse aninda uy
media.addEventListener('change', () => apply(getThemePref()));
apply(getThemePref());
