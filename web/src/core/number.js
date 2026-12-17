// Turkce yazilmis sayiyi okur: nokta binlik, virgul ondaliktir ("1.250" -> 1250, "1.250,50" -> 1250.5).
// Noktadan sonra 1-2 hane varsa ondalik sayilir ("12.50" -> 12.5). Anlasilmayan yazida NaN doner; tahmin edilmez.
export function parseNumber(text) {
  const s = String(text).replace(/[\s₺]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) return Number(s.replaceAll('.', '').replace(',', '.'));
  if (/^\d+([.,]\d{1,2})?$/.test(s)) return Number(s.replace(',', '.'));
  return NaN;
}
