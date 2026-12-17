// 21 gunluk telefonu azaltma programi: gunluk gorevler ve haftalar
export const PROGRAM_DAYS = [
  ['Ekran süreni gör', 'Telefonunun ayarlarından dünkü ekran süreni bul ve not et.'],
  ['En çok kullandığın 3 uygulama', 'En çok vakit geçirdiğin üç uygulamayı bul.'],
  ['Telefonsuz yatak odası', 'Bu gece telefonunu başka bir odada şarj et.'],
  ['Bildirimleri azalt', 'En az 3 uygulamanın bildirimini kapat.'],
  ['Ana ekranı düzenle', 'Sosyal medya uygulamalarını ana ekrandan kaldırıp bir klasöre koy.'],
  ['Açmadan önce bekle', 'En çok kullandığın uygulamayı açmadan önce 10 saniye bekle.'],
  ['İlk haftayı değerlendir', 'Ekran süren azaldı mı? İlk günle karşılaştır.'],
  ['Telefonsuz ilk saat', 'Uyandıktan sonraki ilk saat telefona dokunma.'],
  ['Siyah beyaz ekran', 'Telefonunu bir gün boyunca siyah beyaz kullan.'],
  ['Zaman sınırı', 'Bir sosyal medya uygulamasına günlük 30 dk sınır koy.'],
  ['Yemekte telefon yok', 'Bugünkü öğünlerde telefon masada olmasın.'],
  ['Dürtüyü ertele', 'Canın telefona bakmak istediğinde 10 dakika bekle, sonra hâlâ istiyor musun bak.'],
  ['Bir uygulamayı sil', 'Sana en az faydası olan uygulamayı bir haftalığına sil.'],
  ['İkinci haftayı değerlendir', 'Ekran süreni ilk haftayla karşılaştır.'],
  ['Telefonsuz bir alışkanlık', 'Kitap okumak, yürümek ya da çizim yapmak gibi bir alışkanlık ekle.'],
  ['Arkadaşlarına anlat', 'Bu programı yaptığını bir arkadaşına söyle.'],
  ['2 saat odaklan', 'Bildirimleri kapat ve 2 saat tek bir işle ilgilen.'],
  ['Telefonsuz yürüyüş', '20 dakika telefonu evde bırakarak yürü.'],
  ['22:00’den sonra sosyal medya yok', 'Bu gece 22:00’den sonra sosyal medyaya girme.'],
  ['Zor günler için plan yap', 'Telefonu yine çok kullanırsan ne yapacağını yaz.'],
  ['Kutlama', '21 günü tamamladın. Ekran süreni ilk günle karşılaştır.'],
];

export const PROGRAM_WEEKS = [
  ['1. hafta', 'Tanı', 'Telefonu ne kadar kullandığını öğren.'],
  ['2. hafta', 'Azalt', 'Telefonu daha az kullan.'],
  ['3. hafta', 'Sürdür', 'Kalan zamanda sevdiğin şeyleri yap.'],
];

export const EASIER = { 3: 'Yalnızca 1 uygulamanın bildirimini kapat.' };

export const localDay = () => new Date().toLocaleDateString('en-CA');

// Tercihlerden programin bugunku durumu
export function programState(prefs) {
  const done = prefs.programDone ?? 0;
  const doneToday = prefs.programLastDay === localDay();
  const index = Math.min(20, doneToday ? done - 1 : done); // bugunun gorevi (0'dan)
  return { done, doneToday, index, finished: done >= 21, paused: Boolean(prefs.programPaused) };
}
