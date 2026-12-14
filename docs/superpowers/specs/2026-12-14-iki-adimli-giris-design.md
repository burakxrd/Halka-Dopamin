# İki adımlı giriş (2FA) — tasarım

Tarih: 2026-12-14 · Sahibi: Burak (DevSecOps)

## Neden

Cloudflare Access kaldırılınca site internete açılacak. Şu anki 5 hesap (geliştiriciler) ve sonradan açılacak
hesaplar, şifre çalınsa ya da tahmin edilse bile ele geçirilememeli. İki taraflı bir hedef var: hesaba
yabancı girmesin, sahibi de telefonunu kaybedince kilitli kalmasın.

## Hedefler

- Şifreyle yapılan her girişte ikinci adım zorunlu. Herkes için geçerli; açma/kapama yok, istisna yok.
- İkinci adım varsayılan olarak **e-posta kodu** (zorunlu, kurulum yok).
- **Doğrulama uygulaması (TOTP)** isteğe bağlı. Bağlayan kişiye girişte önce uygulama kodu sorulur;
  "Kodu e-postama gönder" seçeneği her zaman durur.
- Şifre sıfırlama ikinci adımı atlatmaz.

## Hedef olmayanlar

- Kurtarma kodu yok (Burak'ın kararı: kimse saklamıyor). Kurtarma yolu e-posta kodu.
- Passkey yok (ileride TOTP'nin yanına eklenebilir).
- Apple ile girişte ikinci adım yok: Apple hesapları zaten 2FA'lı.
- "Bu cihazı hatırla" yok: oturum zaten 30 gün sürüyor.
- Kayıtta e-posta doğrulaması bu işin parçası değil.

## Bilinçli bedeller

- E-posta yolu hep açık olduğundan hesabın güvenliği, e-posta kutusunun güvenliğine eşittir. TOTP güvenliği
  artırmaz; Resend'e bağımlılığı ve mail beklemeyi kaldırır.
- Resend çökerse TOTP bağlamamış kullanıcılar yeni giriş yapamaz. Açık oturumlar etkilenmez.
- JWT_SECRET değişirse TOTP anahtarları çözülemez. O durumda hesap "TOTP yok" sayılır, e-posta kodu çalışır.

## Yaklaşımlar

1. **E-posta kodu zorunlu + TOTP isteğe bağlı** (seçilen). Mevcut `EmailCode` altyapısını kullanır, TOTP
   `node:crypto` ile yazılır.
2. Yalnızca e-posta kodu. Daha basit, ama Resend çökünce kimse giremez.
3. TOTP + kurtarma kodları. En güçlüsü, ama kurtarma kodu istenmedi.
4. Passkey. Kimlik avına dayanıklı, ama Capacitor uygulamalarında yerel ayar gerektirir; iş birkaç kat büyük.

## Akış

### Giriş

1. `POST /api/auth/login` (e-posta + şifre). Şifre doğruysa **oturum anahtarı verilmez**, şu döner:
   `{ twoFactor: { ticket, methods: ['email'] | ['totp', 'email'], email: 'b***@g***.com' } }`.
   - `ticket`: 10 dakikalık, imzalı bir "ikinci adım" anahtarı. JWT_SECRET'tan türetilen **ayrı bir anahtarla**
     imzalanır; bu yüzden oturum anahtarı yerine geçemez (requireAuth reddeder). İçinde kullanıcı kimliği ve
     oturum sürümü var.
   - TOTP yoksa e-posta kodu bu adımda otomatik gönderilir (son 60 sn içinde gönderildiyse yenisi gitmez,
     eskisi geçerli kalır).
2. `POST /api/auth/2fa` `{ ticket, method: 'totp' | 'email', code }`. Kod doğruysa `{ token, user }` döner.
   Oturum sürümü değiştiyse (bu arada şifre değişti, çıkış yapıldı) bilet geçersizdir.
3. `POST /api/auth/2fa/email` `{ ticket }`: e-posta kodu gönderir (TOTP'lu kullanıcının seçimi ya da yeniden
   gönderme).

Yanlış şifre cevabı değişmiyor; hesap varlığı yine ele verilmiyor. İkinci adım yalnızca şifre doğruysa görünür.

### Sınırlar

- E-posta kodu: amaç `login`. 10 dakika geçerli, 5 yanlışta yanar, dakikada 1 gönderim, günde en fazla 10
  (`login` için; diğer amaçlar 5'te kalır).
- TOTP: RFC 6238, SHA-1, 30 sn, 6 hane, ±1 adım tolerans. Kullanılmış adım tekrar kabul edilmez (son adım
  veritabanında, tek sorguda karşılaştırılarak güncellenir).
- TOTP'de üst üste 10 yanlıştan sonra uygulama yolu kapanır, yalnızca e-posta çalışır. Sayaç veritabanında;
  deployda sıfırlanmaz. Herhangi bir yöntemle başarılı girişte sıfırlanır.
- `/api/auth/2fa` ve `/api/auth/2fa/email` uçları IP başına sınırlı (giriş ile aynı: 15 dk'da 20).

### Doğrulama uygulamasını bağlama ve kaldırma (Profil > Güvenlik)

- `GET /api/profile/2fa` → `{ totp: boolean }`.
- `POST /api/profile/2fa/totp` → yeni anahtar üretir, "bekleyen" olarak saklar, `{ secret, uri }` döner
  (`otpauth://totp/Halka:<e-posta>?secret=…&issuer=Halka`). Ekran QR kodu ve metin anahtarını gösterir;
  telefonda `uri` dokunulabilir bağlantıdır.
- `POST /api/profile/2fa/totp/confirm` `{ code }` → kod bekleyen anahtarla tutarsa etkinleşir.
- `DELETE /api/profile/2fa/totp` `{ code }` → e-posta kodu ister (amaç `totp-off`; `POST /api/profile/code`
  bu amaç için şifreli hesaplarda da kod gönderir).
- Bu uçlar kullanıcı başına sınırlı (`USER_RATE_LIMITS.twoFactor`: saatte 10).

### Veri

- `users`: `totp_secret text`, `totp_pending text`, `totp_last_step bigint`, `totp_failures smallint not null
  default 0`. Hepsi `add column if not exists`.
- TOTP anahtarları AES-256-GCM ile şifreli saklanır; anahtar `sha256('halka-totp:' + JWT_SECRET)`.
- `email_codes.purpose` kısıtına `login` ve `totp-off` eklenir: `drop constraint if exists` + `add constraint`.
  Veri değişmez, ama `DROP` kelimesi şema korumasını durdurur; Burak'ın onayıyla geçer.

### Ekranlar (web, Android ve iPhone aynı arayüz)

- Giriş: şifreden sonra kod adımı. TOTP varsa "Doğrulama uygulamasındaki kod" ve altında "Kodu e-postama
  gönder". Yoksa "<maskeli e-posta> adresine kod gönderdik" ve "Yeniden gönder" (60 sn sayaçlı).
- Profil > "İki adımlı giriş": e-posta kodu (her zaman açık) ve doğrulama uygulaması (bağlı/yok).
  Bağla → "Doğrulama uygulamasında aç" (`otpauth://` bağlantısı) + dokununca kopyalanan anahtar + kod kutusu.
  Kaldır → e-postaya gelen kodla onaylanır.
- Telefonda kimse kendi ekranındaki QR'ı okuyamaz (Burak): QR yalnızca bilgisayarda gösterilir
  (Capacitor uygulaması ya da dokunmatik birincil ekran `(pointer: coarse)` değilse).
- QR için web'e sıfır bağımlılıklı `qrcode-generator` eklenir, yalnızca gerekince yüklenir (ayrı parça).
- Ekran değişiklikleri Yiğit ve Kaan'ın alanında; PR'da belirtilir.

## Yayına alma

1. PR birleşir, migration sütunları ekler. Açık oturumlar etkilenmez.
2. 5 geliştirici bir kez çıkış yapıp girer, isteyen doğrulama uygulamasını bağlar.
3. Sonra Cloudflare Access kaldırılır.

## Testler (sunucu, veritabanısız)

- TOTP: RFC 6238 ek B test vektörleri (SHA-1), ±1 adım, tekrar kullanım reddi.
- Giriş: doğru şifre bilet döner, token dönmez; bilet oturum anahtarı olarak reddedilir; doğru e-posta ya da
  TOTP kodu token verir; oturum sürümü değişince bilet geçersiz.
- TOTP 10 yanlış → uygulama yolu kapalı, e-posta çalışır; başarılı giriş sayacı sıfırlar.
- Şifre sıfırlandıktan sonra giriş yine ikinci adım ister.
- Apple ile giriş ikinci adım istemez.
- TOTP bağlama: yanlış kodla etkinleşmez; kaldırma e-posta kodu ister.

## Uygulayıcıya kalanlar

- Dosya ve fonksiyon adları, hata metinlerinin son hali, mail şablonunun metni.
- Kod adımı ekranının görsel ayrıntıları (mevcut giriş ekranının stiline uyar).
