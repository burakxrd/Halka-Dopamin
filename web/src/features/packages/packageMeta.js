// Ek paketlerin ekranda anlatimi. Anahtarlar sunucudaki PACKAGE_KEYS ile ayni.
export const PACKAGE_INFO = {
  // Anahtar eski adini korur (dagitilmis kodlar calissin); ekranda Grup Paketi
  classroom: {
    name: 'Grup Paketi',
    icon: 'person.2',
    pitch: 'Okul, şirket, kurs ya da kulüp: ekibin için grup kur, görev ver, teslimleri takip et.',
    features: [
      '10 gruba kadar kur: sınıf, iş ekibi, kurs veya topluluk',
      'Her grupta 100 üyeye kadar, tek bir kodla davet',
      'Görevler, teslim takibi, birden fazla yönetici ve gizlilik ayarı',
    ],
    studentNote: 'Gruba katılanların pakete ihtiyacı yok; yöneticinin verdiği kodla ücretsiz katılırlar.',
  },
};

const DATE = { day: 'numeric', month: 'long', year: 'numeric' };
// Paketin durum yazisi (sunucunun gonderdigi acik/kapali bilgisine gore)
export const packageState = (p) => {
  if (p.active) return p.expiresAt ? `Açık · ${new Date(p.expiresAt).toLocaleDateString('tr-TR', DATE)} tarihine kadar` : 'Açık · süresiz';
  if (p.owned) return `Sona erdi · ${new Date(p.expiresAt).toLocaleDateString('tr-TR', DATE)}`;
  return 'Kapalı';
};
