# Çalışma Günlüğü

Herkes kendi gününde işini bitirince buraya kısa bir özet yazar. Yeni kayıt en üste eklenir.

## Çalışma günleri

| Gün | Kim |
|---|---|
| Pazartesi | Yiğit |
| Perşembe | Kaan |
| Cuma | Muhammet |
| Cumartesi | Caner |
| Pazar | Burak |

## Nasıl yazılır

- Başlık: `## YYYY-AA-GG Gün — İsim`
- Altına 1–5 madde. Ne yaptığını herkesin anlayacağı dille yaz, teknik ayrıntıya girme.
- Sadece önemli işler yazılır: kullanıcının fark edeceği değişiklikler, yeni özellikler, kurulum ve altyapı değişiklikleri. Lint uyarısı, küçük düzeltme, yazım hatası, ufak yeniden düzenleme gibi küçük işler **yazılmaz**.
- Yarım kalan bir iş varsa sonuna `Yarım kalan:` diye ekle.
- Sıradaki kişiden bir şey isteyeceksen sonuna `Sıradakine not:` diye ekle.

---

## 2026-12-07 Pazartesi — Yiğit

- Arkadaş grubuna "Ortak Projeler" geldi. Grup bir konu seçip projeyi birkaç cümleyle anlatıyor; herkes projede kendi görevini üstleniyor, yaptığını kısa notla paylaşıyor, arkadaşlarının paylaşımlarını beğenebiliyor. İlerleme çubuğu biten görev sayısını gösteriyor. Grupta aynı anda en fazla 3 proje açık olabiliyor. Eski "ortak hedef" kaybolmadan bir projeye taşındı.
- Aynı anda en fazla 10 aktif alışkanlık takip edilebiliyor. Arşivdekiler sayılmıyor; sınırın üstündeki eski hesaplarda hiçbir şey silinmedi, sadece yenisi eklenemiyor.
- Oyunlara skor geldi (iki kişinin birbirine karşı skoru ve grup skor tablosu). Gizli Kelime artık tek başına da oynanıyor; 4–7 harfli 300'den fazla kelime var ve kişisel istatistik tutuluyor.
- Bugün ekranı kişiselleşti: yeni hesap açan kişi Bugün'de yalnızca büyük bir "Ekle" düğmesi görüyor; halka, alışkanlıklar, canım çekiyor, günü değerlendir, odak seansı, 21 günlük program ve arkadaş haberlerinden istediğini ekleyip sürükleyerek sıralıyor, istemediğini kaldırıyor. Eski hesapların ekranı değişmedi, onlar da isterse düzenleyebiliyor.
- Hesap açılışında 1 dakikalık başlangıç odak testi (bilimsel PVT-B testinin kısa hâli) var; "Sonra Yap" ile atlanabiliyor, Gelişim'den sonradan yapılabiliyor. Her pazar 3 dakikalık haftalık test Bugün'de kendiliğinden çıkıyor; Gelişim'de başlangıçtan bu yana ne kadar değiştiği görünüyor.

## 2026-12-06 Pazar — Burak

- Uygulamayı sunucuya taşıdım. halka.aegis.net.tr artık bu repodaki sürümü çalıştırıyor. Eski sürüm sunucudan kaldırıldı.
- Otomatik güncellemeyi kurdum. `main`'e yapılan her değişiklik birkaç dakika içinde kendiliğinden siteye yansıyor. GitHub önce testleri çalıştırıyor, testler geçerse sunucudaki Watchtower yeni sürümü alıp uygulamayı yeniliyor.
- Resend ile e-posta gönderimini açtım. "Şifremi unuttum" deyince sıfırlama e-postası artık gerçekten gidiyor. E-postanın tasarımı eski sürümdeki şablon.
- Bu çalışma günlüğünü açtım.
- Otomatik derleme artık sadece sitenin kodu değişince çalışıyor. Bu günlüğe ya da belgelere yazmak siteyi yeniden başlatmıyor.
- Claude ile çalışmanın kurallarını yazdım. Claude önce plan yapıyor, sorularını baştan soruyor, sonra iş bitene kadar duraksamadan çalışıyor. Herkes aynı skill'leri kullansın diye bunlar repoya eklendi; repo ilk açıldığında kurulum için soruluyor.
- Sıradakine not (Pazartesi, Yiğit): `TODO.md` dosyasındaki ilk iki görev senin: önce mobildeki "Uygulamayı indir" bandı, sonra dürtme bildirimi. Nasıl yapılacağı orada ayrıntılı yazıyor. Bunlar bitince kodu baştan sona incele (sunucu, web arayüzü, veritabanı şeması, güvenlik) ve önerdiğin işleri `TODO.md`'nin en altındaki bölüme tek satırlık küçük görevler halinde ekle. Her görev yarım günde bitebilecek büyüklükte olsun. Önem sırasına göre dizilsin: önce hatalar ve güvenlik, sonra kullanıcının fark edeceği iyileştirmeler, en son kod temizliği.
