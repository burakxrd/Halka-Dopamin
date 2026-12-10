// Turkce ad ekleri: "Caner'i", "Ece'yi", "Burak'ı" (belirtme hali, unlu uyumu)
const BACK = { a: 'ı', ı: 'ı', o: 'u', u: 'u' };
const FRONT = { e: 'i', i: 'i', ö: 'ü', ü: 'ü' };
const VOWEL = /[aeıioöuü]/;

export function accusative(name) {
  const n = String(name ?? '').trim();
  const lower = n.toLocaleLowerCase('tr-TR');
  const last = [...lower].reverse().find((ch) => VOWEL.test(ch)) ?? 'e';
  const suffix = BACK[last] ?? FRONT[last] ?? 'i';
  return `${n}'${VOWEL.test(lower.at(-1) ?? '') ? 'y' : ''}${suffix}`;
}

// "Caner", "Caner ve Ece", "Caner ve 2 kişi"
export const namesText = (names) => (names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} ve ${names[1]}` : `${names[0]} ve ${names.length - 1} kişi`);

// "şimdi", "5 dk önce", "2 sa önce", "dün", "3 gün önce"
export function sinceText(iso, now = Date.now()) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (!Number.isFinite(s) || s < 60) return 'şimdi';
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'dün' : `${d} gün önce`;
}
