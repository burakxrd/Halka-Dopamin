// Arka plan isiklarinin paleti. Secim (hazir palet adi ya da ozel HSL) cihazda ve hesapta (prefs) tutulur.
// Renkler <html> uzerinde --glow-l-1..4 (acik tema) ve --glow-d-1..4 (koyu tema) degiskenlerine yazilir;
// theme.css aktif temaya gore --glow-1..4'u bunlardan secer. Boylece tema degisince yeniden hesap gerekmez.

export const PALETTES = [
  { id: 'aurora', name: 'Aurora', light: ['#8EEBDD', '#AEB6FF', '#9FD4FF', '#C9B5FF'], dark: ['#14C8B4', '#4B4BFF', '#1E90FF', '#7A3CFF'] },
  { id: 'sunset', name: 'Gün batımı', light: ['#FFB3A7', '#FFD3A8', '#F7A8C8', '#FFE0A3'], dark: ['#FF5E62', '#FF9966', '#C2185B', '#FFB347'] },
  { id: 'forest', name: 'Orman', light: ['#A8EBC0', '#9ED9C3', '#D7F0A0', '#B5E8D0'], dark: ['#1DB954', '#0E7C61', '#A3D93B', '#21A179'] },
  { id: 'ocean', name: 'Okyanus', light: ['#9FE6F5', '#A3CDFF', '#B0C4FF', '#A8F0EE'], dark: ['#00B4DB', '#0083B0', '#1A5CFF', '#36D1DC'] },
  { id: 'lavender', name: 'Lavanta', light: ['#D9C2FF', '#C3B5FF', '#FFC2DD', '#CBB8FF'], dark: ['#B57BFF', '#7F5AF0', '#FF7EB3', '#6A4CFF'] },
  { id: 'firefly', name: 'Ateş böceği', light: ['#FFE89A', '#FFC79A', '#A8EEDC', '#FFB3C1'], dark: ['#FFD23F', '#F77F00', '#3BCEAC', '#EE4266'] },
];
export const DEFAULT_PALETTE = 'aurora';

// Ozel palette parlaklik (HSL L) temaya gore bu araliklarda kalir: yazilar okunur kalsin
export const LIGHT_RANGE = { light: [65, 92], dark: [30, 70] };
export const SAT_RANGE = [15, 100];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lightnessFor = (light, theme) => {
  const [a, b] = LIGHT_RANGE[theme];
  return Math.round(a + ((b - a) * clamp(light, 0, 100)) / 100);
};
export const hsl = (h, s, l) => `hsl(${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%)`;

// Ozel paletin dort rengi (tema icin)
export const customColors = (c, theme) => c.hues.map((h) => hsl(h, c.sat, lightnessFor(c.light, theme)));

const hexToHsl = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
};

// Hazir paletten ozel ayara baslangic: tonlar paletin, canlilik ve parlaklik ortalamasi
export const customFrom = (paletteId, theme) => {
  const p = PALETTES.find((x) => x.id === paletteId) ?? PALETTES[0];
  const list = p[theme].map(hexToHsl);
  const avg = (k) => list.reduce((t, x) => t + x[k], 0) / list.length;
  const [a, b] = LIGHT_RANGE[theme];
  return {
    hues: list.map((x) => Math.round(x.h) % 360),
    sat: Math.round(clamp(avg('s'), ...SAT_RANGE)),
    light: Math.round(clamp(((avg('l') - a) / (b - a)) * 100, 0, 100)),
  };
};

// Secimden iki temanin renkleri
export const glowColors = ({ glowPalette, glowCustom } = {}) => {
  if (glowPalette === 'custom' && glowCustom) return { light: customColors(glowCustom, 'light'), dark: customColors(glowCustom, 'dark') };
  const p = PALETTES.find((x) => x.id === glowPalette) ?? PALETTES[0];
  return { light: p.light, dark: p.dark };
};

const CACHE = 'halka.glow'; // acilista hesap gelmeden once uygulanir

export function applyGlow(sel, { save = true } = {}) {
  const { light, dark } = glowColors(sel);
  const s = document.documentElement.style;
  light.forEach((c, i) => s.setProperty(`--glow-l-${i + 1}`, c));
  dark.forEach((c, i) => s.setProperty(`--glow-d-${i + 1}`, c));
  if (save) localStorage.setItem(CACHE, JSON.stringify({ glowPalette: sel?.glowPalette ?? DEFAULT_PALETTE, glowCustom: sel?.glowCustom ?? null }));
}

// Cihazdaki son secim (ilk boyamada)
try {
  const cached = JSON.parse(localStorage.getItem(CACHE));
  if (cached) applyGlow(cached, { save: false });
} catch {
  // bozuk kopya: varsayilan palet kalir, tercihler gelince duzelir
}

// Rastgele: dort isiga rastgele ton
export const randomHues = () => Array.from({ length: 4 }, () => Math.floor(Math.random() * 360));
// Uyumlu: secili tona gore ton, +30, -30, +60
export const harmonyHues = (h) => [h, h + 30, h - 30, h + 60].map((x) => ((x % 360) + 360) % 360);
