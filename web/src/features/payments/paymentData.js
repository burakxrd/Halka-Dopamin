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

// Rozet: listedeki servisse markanin rengi, degilse turun rengi
export const badgeOf = (p) => (p.service && SERVICES[p.service] ? SERVICES[p.service] : p.kind === 'subscription' ? { color: '#8e8e93', glyph: p.name.slice(0, 1).toLocaleUpperCase('tr') } : KINDS[p.kind]);

export const tl = (n) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺`;
export const monthlyTotal = (list) => list.reduce((s, p) => s + p.amount, 0);
export const leftText = (n) => (n <= 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün sonra`);
