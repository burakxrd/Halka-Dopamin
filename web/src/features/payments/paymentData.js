// Duzenli odemeler: sabitler sunucudaki domain/Payment.js ile ayni olmali.
export const PAYMENT_LIMIT = 60;
export const PAYMENT_NAME_MAX = 40;

// Resmi logo kullanilmaz: markanin renginde rozet ve basit bir harf/simge
export const SERVICES = {
  spotify: { name: 'Spotify', color: '#1db954', glyph: 'S', category: 'music' },
  netflix: { name: 'Netflix', color: '#e50914', glyph: 'N', category: 'entertainment' },
  youtube: { name: 'YouTube Premium', color: '#ff0000', glyph: '▶', category: 'entertainment' },
  disney: { name: 'Disney+', color: '#113ccf', glyph: 'D+', category: 'entertainment' },
  prime: { name: 'Amazon Prime', color: '#00a8e1', glyph: 'P', category: 'entertainment' },
  apple: { name: 'Apple', color: '#fa243c', glyph: '♪', category: 'music' },
  icloud: { name: 'iCloud', color: '#3693f3', glyph: '☁', category: 'storage' },
  google: { name: 'Google One', color: '#4285f4', glyph: 'G', category: 'storage' },
  chatgpt: { name: 'ChatGPT', color: '#10a37f', glyph: '✦', category: 'ai' },
  claude: { name: 'Claude', color: '#d97757', category: 'ai' },
  gemini: { name: 'Gemini', color: '#4285f4', category: 'ai' },
  copilot: { name: 'GitHub Copilot', color: '#24292f', category: 'ai' },
  perplexity: { name: 'Perplexity', color: '#20808d', category: 'ai' },
  youtubemusic: { name: 'YouTube Music', color: '#ff0033', category: 'music' },
  deezer: { name: 'Deezer', color: '#a238ff', category: 'music' },
  amazonmusic: { name: 'Amazon Music', color: '#25d1da', category: 'music' },
  audible: { name: 'Audible', color: '#f8991c', category: 'music' },
  hbo: { name: 'HBO Max', color: '#5822b4', category: 'entertainment' },
  exxen: { name: 'Exxen', color: '#ffc400', category: 'entertainment' },
  tabii: { name: 'Tabii', color: '#00b2a9', category: 'entertainment' },
  gain: { name: 'Gain', color: '#ff3d6b', category: 'entertainment' },
  appletv: { name: 'Apple TV+', color: '#1c1c1e', category: 'entertainment' },
  twitch: { name: 'Twitch', color: '#9146ff', category: 'entertainment' },
  discord: { name: 'Discord Nitro', color: '#5865f2', category: 'entertainment' },
  xbox: { name: 'Xbox Game Pass', color: '#107c10', category: 'entertainment' },
  playstation: { name: 'PlayStation Plus', color: '#0070d1', category: 'entertainment' },
  duolingo: { name: 'Duolingo', color: '#58cc02', category: 'other' },
  strava: { name: 'Strava', color: '#fc4c02', category: 'other' },
  linkedin: { name: 'LinkedIn Premium', color: '#0a66c2', category: 'other' },
  x: { name: 'X Premium', color: '#14171a', category: 'other' },
  snapchat: { name: 'Snapchat+', color: '#fffc00', category: 'other' },
  microsoft365: { name: 'Microsoft 365', color: '#d83b01', category: 'storage' },
  dropbox: { name: 'Dropbox', color: '#0061ff', category: 'storage' },
  adobe: { name: 'Adobe', color: '#fa0f00', category: 'other' },
  canva: { name: 'Canva', color: '#00c4cc', category: 'other' },
  notion: { name: 'Notion', color: '#2b2b2b', category: 'other' },
};

export const KINDS = {
  rent: { label: 'Kira', color: '#7c6cff', glyph: '⌂' },
  bill: { label: 'Fatura', color: '#ffa057', glyph: '⚡' },
  installment: { label: 'Taksit', color: '#2fa8ff', glyph: '▤' },
  dues: { label: 'Aidat', color: '#22c38e', glyph: '◈' },
  subscription: { label: 'Abonelik', color: '#ff7fa6', glyph: '↻' },
  other: { label: 'Diğer', color: '#8e8e93', glyph: '•' },
};

export const CATEGORIES = { entertainment: 'Eğlence', music: 'Müzik', storage: 'Depolama', ai: 'Yapay zekâ', other: 'Diğer' };

export const LEADS = [
  [7, '1 hafta önce'],
  [3, '3 gün önce'],
  [2, '2 gün önce'],
  [1, '1 gün önce'],
  [0, 'O gün'],
];

export const tl = (n) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺`;
// Biten taksit (daysLeft null) toplamlara girmez; yillikta taksit yalnizca kalan ay kadar sayilir
export const isFinished = (p) => p.daysLeft == null;
export const monthlyTotal = (list) => list.reduce((s, p) => s + (isFinished(p) ? 0 : p.amount), 0);
export const yearlyTotal = (list) => list.reduce((s, p) => s + p.amount * Math.min(12, p.remaining ?? 12), 0);
export const leftText = (n) => (n <= 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün sonra`);
