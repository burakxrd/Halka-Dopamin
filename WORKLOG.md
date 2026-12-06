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
- Yarım kalan bir iş varsa sonuna `Yarım kalan:` diye ekle.

---

## 2026-12-06 Pazar — Burak

- Uygulamayı sunucuya taşıdım. halka.aegis.net.tr artık bu repodaki sürümü çalıştırıyor. Eski sürüm sunucudan kaldırıldı.
- Otomatik güncellemeyi kurdum. `main`'e yapılan her değişiklik birkaç dakika içinde kendiliğinden siteye yansıyor. GitHub önce testleri çalıştırıyor, testler geçerse sunucudaki Watchtower yeni sürümü alıp uygulamayı yeniliyor.
- Resend ile e-posta gönderimini açtım. "Şifremi unuttum" deyince sıfırlama e-postası artık gerçekten gidiyor. E-postanın tasarımı eski sürümdeki şablon.
- Bu çalışma günlüğünü açtım.
- Otomatik derleme artık sadece sitenin kodu değişince çalışıyor. Bu günlüğe ya da belgelere yazmak siteyi yeniden başlatmıyor.
- Claude ile çalışmanın kurallarını yazdım. Claude önce plan yapıyor, sorularını baştan soruyor, sonra iş bitene kadar duraksamadan çalışıyor. Herkes aynı skill'leri kullansın diye bunlar repoya eklendi; repo ilk açıldığında kurulum için soruluyor.
- Sayfalardaki veri yükleme yardımcısındaki bir kod uyarısını giderdim. Artık "yenile" her zaman sayfanın güncel isteğini gönderiyor; kullanıcı açısından başka bir değişiklik yok.
