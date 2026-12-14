// Ek paketlerin ekranda anlatimi. Anahtarlar sunucudaki PACKAGE_KEYS ile ayni.
export const PACKAGE_INFO = {
  classroom: {
    name: 'Sınıf Paketi',
    icon: 'graduationcap',
    pitch: 'Öğretmenler için: sınıf kur, ders aç, ödev ver ve teslimleri tek yerden takip et.',
    features: [
      'Sınıf kur ve öğrencilerini tek bir kodla davet et (sınıf başına 40 öğrenci)',
      'Ders aç, teslim günüyle ödev ver, duyuru yaz',
      'Her ödevde kimin teslim edip kimin etmediğini gör',
      'Öğrenciler birbirinin teslimini görmez; yalnızca sen görürsün',
    ],
    studentNote: 'Öğrencilerin pakete ihtiyacı yok; öğretmenin verdiği sınıf koduyla ücretsiz katılırlar.',
  },
};

const DATE = { day: 'numeric', month: 'long', year: 'numeric' };
// Paketin durum yazisi (sunucunun gonderdigi acik/kapali bilgisine gore)
export const packageState = (p) => {
  if (p.active) return p.expiresAt ? `Açık · ${new Date(p.expiresAt).toLocaleDateString('tr-TR', DATE)} tarihine kadar` : 'Açık · süresiz';
  if (p.owned) return `Sona erdi · ${new Date(p.expiresAt).toLocaleDateString('tr-TR', DATE)}`;
  return 'Kapalı';
};
