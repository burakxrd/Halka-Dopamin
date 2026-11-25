// 21 gunluk dijital denge programi: gunluk gorevler ve haftalar
export const PROGRAM_DAYS = [
  ['Ekran süreni gör', 'Ekran Süresi’ne bak; yargılamadan sadece not et.'],
  ['En çok çeken 3 uygulama', 'Seni en çok çeken üç uygulamayı belirle.'],
  ['Telefon yatak odası dışında', 'Bu gece şarjı başka odada yap.'],
  ['Bildirimleri ayıkla', 'En az 3 uygulamanın bildirimini kapat. İnsanlardan gelenler kalsın.'],
  ['Ana ekranı sadeleştir', 'Sosyal medyayı ana ekrandan bir klasöre taşı.'],
  ['Duraklamayı aç', 'Seni en çok çeken uygulamada duraklamayı etkinleştir.'],
  ['Haftalık ayna', 'İlk haftana bak: neler değişti?'],
  ['Telefonsuz ilk saat', 'Uyandıktan sonraki ilk saat telefona dokunma.'],
  ['Gri ton günü', 'Ekranı bir gün gri tonda kullan.'],
  ['Zaman sınırı', 'Bir sosyal medya uygulamasına günlük 30 dk sınır koy.'],
  ['Yemekte telefon yok', 'Bugünkü öğünlerde telefon masada olmasın.'],
  ['Dürtüyü yaz', 'Bir dürtü geldiğinde “Canım çekiyor”da adını koy.'],
  ['Bir uygulamayı sil', 'Sana en az iyi gelen uygulamayı bir haftalığına kaldır.'],
  ['Haftalık ayna', 'İkinci haftayı ilkiyle karşılaştır.'],
  ['Analog bir alışkanlık', 'Kitap, yürüyüş ya da çizim: ekransız bir alışkanlık ekle.'],
  ['Çemberine söyle', 'Programda olduğunu çemberine haber ver.'],
  ['2 saatlik odak', 'Bildirimler kapalı tek bir odak bloğu yap.'],
  ['Telefonsuz yürüyüş', '20 dakika telefonu evde bırakarak yürü.'],
  ['22:00 kilidi', 'Gece kilidini kalıcı olarak aç.'],
  ['Geri dönüş planı', 'Kayarsan ne yapacağını bir cümleyle yaz.'],
  ['Kutlama', '21 gün. Yeni ritmine bak ve devam et.'],
];

export const PROGRAM_WEEKS = [
  ['1. hafta', 'Farkındalık', 'Ne olduğunu gör.'],
  ['2. hafta', 'Sürtünme', 'Dürtüyle ekran arasına mesafe koy.'],
  ['3. hafta', 'Yeni ritim', 'Boşalan zamanı kendinle doldur.'],
];

export const EASIER = { 3: 'Sadece en çok çeken 1 uygulamanın bildirimini kapat.' };

export const localDay = () => new Date().toLocaleDateString('en-CA');

// Tercihlerden programin bugunku durumu
export function programState(prefs) {
  const done = prefs.programDone ?? 0;
  const doneToday = prefs.programLastDay === localDay();
  const index = Math.min(20, doneToday ? done - 1 : done); // bugunun gorevi (0'dan)
  return { done, doneToday, index, finished: done >= 21, paused: Boolean(prefs.programPaused) };
}
