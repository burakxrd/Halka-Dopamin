// Ortak projeler: hazir oneriler ve yazi bicimleri

export const DESCRIPTION_MIN = 20; // sunucudaki DESCRIPTION_MIN ile ayni
export const DESCRIPTION_MAX = 600;
export const TODO_MAX = 120; // sunucudaki TODO_MAX ile ayni
export const ROLE_MAX = 80; // sunucudaki ROLE_MAX ile ayni

// Proje fikirleri: konu + birkac cumlelik tanim ornegi
export const IDEAS = [
  {
    title: 'Bir kitabı birlikte okuyup tartışmak',
    description: 'Hepimizin okuyacağı bir kitap seçiyoruz. Her hafta birkaç bölüm okuyup aklımızda kalanları paylaşıyoruz. Sonunda kitabı birlikte değerlendiriyoruz.',
  },
  {
    title: 'Bir konuyu araştırıp sunum hazırlamak',
    description: 'Merak ettiğimiz bir konuyu seçip parçalara bölüyoruz. Herkes kendi kısmını araştırıyor, sonunda bulduklarımızı tek bir sunumda topluyoruz.',
  },
  {
    title: 'Birlikte yeni bir beceri öğrenmek',
    description: 'Hepimizin öğrenmek istediği bir beceri seçiyoruz (dil, enstrüman, kod gibi). Her gün biraz çalışıp öğrendiklerimizi birbirimize anlatıyoruz.',
  },
];

const localDay = (d = new Date()) => d.toLocaleDateString('sv'); // YYYY-MM-DD

// today: sunucunun gonderdigi gun; verilmezse cihazin gunu
export function dayLabel(day, today = localDay()) {
  const y = new Date(`${today}T12:00:00`);
  y.setDate(y.getDate() - 1);
  if (day === today) return 'Bugün';
  if (day === localDay(y)) return 'Dün';
  return new Date(`${day}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
}

export const endsLabel = (endsOn) => (!endsOn ? null : endsOn < localDay() ? 'Süresi doldu' : `Son gün: ${dayLabel(endsOn).toLocaleLowerCase('tr-TR')}`);

// Kartta ve sayfada ozet satiri
export function progressText(p) {
  if (!p.updates) return 'Henüz paylaşım yok';
  return `${p.updates} paylaşım${p.lastDay ? ` · Son paylaşım: ${dayLabel(p.lastDay, p.today)}` : ''}`;
}
