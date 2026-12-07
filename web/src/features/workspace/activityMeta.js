// Ortak alan: aktivite turleri, hazir oneriler ve yazi bicimleri

export const KINDS = {
  target: { label: 'Hedefli', hint: 'Herkes yaptığı miktarı ekler, grupça hedefe ulaşırsınız.', icon: 'target' },
  daily: { label: 'Her gün', hint: 'Herkes yaptığı gün “Bugün yaptım” der.', icon: 'clock' },
  free: { label: 'Serbest', hint: 'Sayı yok; herkes kendi görevini yazar ve ne yaptığını paylaşır.', icon: 'list.bullet' },
};

export const IDEAS = {
  target: [
    { title: 'Bu ay birlikte 20 kitap okuyalım', target: 20, unit: 'kitap' },
    { title: 'Bu hafta toplam 50 km yürüyelim', target: 50, unit: 'km' },
    { title: 'Bu ay 1000 sayfa okuyalım', target: 1000, unit: 'sayfa' },
  ],
  daily: [
    { title: 'Yatmadan 1 saat önce ekranı bırakmak' },
    { title: 'Her gün 20 dakika yürümek' },
    { title: 'Yemekte telefona bakmamak' },
  ],
  free: [{ title: 'Ortak proje' }, { title: 'Taşınma hazırlığı' }, { title: 'Sınav hazırlığı' }],
};

export const fmt = (n) => Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 2 });

// Kartta ve sayfada ilerleme cumlesi
export function progressText(a) {
  const p = a.progress;
  if (a.kind === 'target') return `${fmt(p.done)} / ${fmt(p.goal)} ${a.unit}`;
  if (a.kind === 'daily') return `Bu hafta grupça ${p.done} kez yapıldı`;
  return p.done ? `${p.done} paylaşım` : 'Henüz paylaşım yok';
}

const localDay = (d = new Date()) => d.toLocaleDateString('sv'); // YYYY-MM-DD
export function dayLabel(day) {
  const today = localDay();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (day === today) return 'Bugün';
  if (day === localDay(y)) return 'Dün';
  return new Date(`${day}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
}

export const endsLabel = (endsOn) => (!endsOn ? null : endsOn < localDay() ? 'Süresi doldu' : `Son gün: ${dayLabel(endsOn).toLocaleLowerCase('tr-TR')}`);
