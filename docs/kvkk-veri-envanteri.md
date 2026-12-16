# KVKK veri envanteri

Halka'nın işlediği kişisel verilerin listesi. Kullanıcıya gösterilen metinler `web/src/features/legal/legalTexts.js` içinde (`/kvkk` ve `/gizlilik` sayfaları). Yeni bir tablo, kişisel veri alanı, dış hizmet ya da üyeler arası paylaşım eklenince bu dosya ve o metinler aynı PR'da güncellenir.

Son güncelleme: 2026-12-16. Veri sorumlusu: Halka ekibi, başvuru adresi info@aegis.net.tr.

## Veriler

| Veri grubu | Nerede (tablo) | Amaç | Hukuki sebep (KVKK m. 5/2) | Saklama |
|---|---|---|---|---|
| Ad, e-posta, profil fotoğrafı | `users` (`name`, `email`, `avatar`) | Hesap, giriş, gruplarda görünme | c (sözleşme) | Hesap silinene kadar |
| Şifre karması, oturum sürümü, Apple kimliği | `users` (`password_hash`, `token_version`, `apple_sub`) | Giriş ve hesap güvenliği | c, f | Hesap silinene kadar |
| İki adımlı giriş anahtarı (şifreli) | `users` (`totp_*`) | Hesap güvenliği | c, f | Kullanıcı kaldırana ya da hesap silinene kadar |
| E-posta kodları, şifre sıfırlama bağlantıları | `email_codes`, `password_resets` | Kimlik doğrulama | c, f | Kısa süreli (kod 10 dk) |
| Alışkanlıklar, kategoriler, işaretlemeler, gün notları | `habits`, `habit_categories`, `habit_logs`, `day_notes` | Uygulamanın ana işlevi | c | Sıfırlanana ya da hesap silinene kadar |
| "Canım çekiyor" kayıtları ve notları | `cravings`, `craving_notes` | Uygulamanın işlevi | c | Sıfırlanana ya da hesap silinene kadar |
| Odak seansları, odak testleri | `focus_sessions`, `focus_tests`, `focus_baselines` | Uygulamanın işlevi | c | Sıfırlanana ya da hesap silinene kadar |
| Hatırlatıcılar | `reminders` | Hatırlatma bildirimi | c | Sıfırlanana ya da hesap silinene kadar |
| Tercihler | `user_prefs` | Uygulama ayarları | c | Hesap silinene kadar |
| Gruplar, sınıflar, davetler, dürtmeler, destekler, etkinlikler, yapılacaklar, raporlar, beğeniler | `circles`, `circle_*`, `class_members`, `todo_reminders` | Arkadaş grubu ve sınıf özellikleri | c | Gruptan ayrılana ya da hesap silinene kadar |
| Yüklenen dosyalar | `circle_report_files`, Supabase Storage | Teslim ve paylaşımlar | c | Silinene ya da hesap silinene kadar (`storage_trash` ile temizlenir) |
| Bildirim aboneliği | `push_subscriptions` | Bildirim gönderme | c | Kapatılana ya da hesap silinene kadar |
| Lisans kodu kullanımı, paketler | `license_redemptions`, `user_packages` | Paket özellikleri | c | Hesap silinene kadar |
| IP adresi, istek bilgileri | Sunucu belleği (istek sınırları), Cloudflare ve sunucu logları | Kötüye kullanımı ve saldırıları engelleme | f | Kısa süreli, hesaba bağlanmaz |

Telefonda kalanlar (sunucuya gitmez): Ekran Süresi verileri, `localStorage`'daki oturum anahtarı ve küçük arayüz ayarları (tema, son görülen söz vb.). Çerez kullanılmaz.

Özel nitelikli veri istenmez. Serbest metin alanlarına (notlar, raporlar) kullanıcı kendisi yazabilir; metinlerde bunu yazmamasını öneriyoruz.

## Aktarılan yerler

| Alıcı | Ne için | Ülke | Aktarılan veri |
|---|---|---|---|
| Supabase | Veritabanı, dosya depolama | Almanya (eu-central-1) | Yukarıdaki tabloların hepsi |
| Cloudflare | Trafik iletimi, koruma | ABD, küresel | IP adresi, istekler |
| E-posta hizmeti (SMTP, Resend) | Kod ve sıfırlama e-postaları | ABD | E-posta adresi, ad, e-posta içeriği |
| Tarayıcı ve telefon bildirim servisleri (Google, Apple, Mozilla, Microsoft) | Bildirim iletimi | ABD | Bildirim içeriği, abonelik adresi |
| Grup ve sınıf üyeleri | Ortak özellikler | — | Ad, fotoğraf, gruba açılan alışkanlıkların günlük durumu, paylaşımlar |

Uygulama sunucusu Türkiye'de (VPS, önünde Cloudflare).

## Kullanıcının hakları ve uygulamadaki karşılığı

| Hak (KVKK m. 11) | Nasıl |
|---|---|
| Bilgi isteme, kopyasını alma | Profil > Verilerimi indir (`GET /api/profile/export`) |
| Kayıtları silme, hesabı koruma | Profil > Verilerimi sıfırla (`POST /api/profile/reset`) |
| Hesabı ve bütün verileri silme | Profil > Hesabı Sil (`DELETE /api/profile`) |
| Düzeltme | Profil'de ad, e-posta, fotoğraf değiştirme |
| Diğer talepler | info@aegis.net.tr, 30 gün içinde yanıt |

## Açık işler

`TODO.md` > DevSecOps: avukat incelemesi, veri sorumlusunun adresi, yurt dışı aktarım için standart sözleşme bildirimi, VERBİS muafiyeti.
