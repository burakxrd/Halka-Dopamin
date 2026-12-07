# Yapılacaklar

Herkes kendi alanının bölümünden iş alır (alanlar CLAUDE.md'de). Biten görevi listeden sil. Her bölümde en önemli iş en üstte durur.

- **Frontend:** Yiğit, Kaan
- **Backend:** Muhammet, Caner
- **DevSecOps:** Burak

Ayrıntılı görev tarifleri (1 ve 2) en altta.

---

## Frontend (Yiğit, Kaan)

- [ ] Mobilde "Uygulamayı indir" bandı. Tarifi aşağıda (1).
- [ ] Dürtme bildirimi büyük ölçüde yapıldı (service worker, abonelik, gönderim). Tarifteki (2) adımlarla karşılaştır, eksik kalanı tamamla ya da bu satırı sil.
- [ ] Hata olunca boş kalan ekranlar: `ProfilePage`, `WidgetPage`, `ChainPage`, `FocusPage`, `HabitsPage`, `StreakBrokenPage`, `HabitDetailPage`. Hata mesajı ve "tekrar dene" göster.
- [ ] Uygulama "bugün"ü bazı yerlerde cihaz saatinden (UTC) hesaplıyor (`HabitDetailPage`, `TodayPage`, `calm/programData`). Gece 00:00–03:00 arası yanlış gün çıkıyor; sunucunun `today` değerini kullan.
- [ ] Kayıt ekranındaki "Kullanım Koşulları" ve "Gizlilik" yazıları gerçek sayfalara bağlansın (App Store için de gerekli).
- [ ] Oyun ekranı 3 saniyede bir sunucuya soruyor. Sıra sende değilken aralığı uzat.

## Backend (Muhammet, Caner)

- [ ] Arkadaşlar ekranı: sunucu her üye için ayrı sorgu atıyor, istemci bunu 30 saniyede bir tekrarlıyor. Üyelerin skorlarını tek sorguda al; yoklamayı 60 saniyeye çıkarmak için frontend'e haber ver.
- [ ] Hesap silme ve gruptan ayrılma tek transaction'da çalışsın (`deleteAccount`, `PgCircleRepository.removeMember`). Şu an yarıda kalırsa veri yarım siliniyor.
- [ ] Toplu alışkanlık ekleme (`createMany`) tek transaction'da çalışsın. Uzun kategori adında bir kısmı eklenip kalıyor.
- [ ] Aynı anda tek aktif oyun kuralı için `games` tablosuna partial unique index ekle. Şu an iki istek aynı anda gelirse iki oyun açılıyor.
- [ ] Profil özeti 2000 yılından beri bütün kayıtları çekiyor. Sayıları SQL'de hesapla.
- [ ] "Bulunamadı" ve "üye değilsin" hataları 400 yerine 404/403 dönsün (`NotFoundError`, `ForbiddenError` ekle).
- [ ] Şemaya `CHECK` kısıtları (kind, measure, frequency, status, outcome) ve eksik indeksler (`games.circle_id`, `circle_invites.circle_id`, `habits.category_id`) ekle.
- [ ] Arkadaş grubu use case'lerine test yaz: üye sınırı, davet süresi, dürtme sınırı, ayrılınca temizlik.

## DevSecOps (Burak)

- [ ] Apple ile açılan hesapta silme ve ilk şifre belirleme için e-postayla gelen kod iste. Şu an çalınan oturum anahtarıyla "SİL" yazılıp hesap silinebiliyor.
- [ ] Dürtme, destek, dışa aktarma, davet kodu ve oyun uçlarına kullanıcı başına istek sınırı ekle.
- [ ] Aynı isimde iki aktif alışkanlığı veritabanı da engellesin (unique index). Önce mevcut tekrar eden kayıtlar temizlenmeli (veri silme, `sema-onayli` gerekir).

---

## Görev tarifleri


### 1. Mobilde "Uygulamayı indir" bandı (Burak'tan, Yiğit'e)

**Amaç:** Site telefondan açılınca alttan "Halka'yı telefonuna indir" bandı çıksın. Bilgisayarda hiç çıkmasın, uygulama zaten yüklüyse de çıkmasın. Android'de Chrome'un kendi "Uygulamayı yükle" penceresi açılsın, iPhone'da da ana ekrana ekleme adımları gösterilsin.

Site zaten yüklenebilir bir web uygulaması (PWA): `web/public/manifest.webmanifest`, ikonlar ve `index.html` içindeki apple meta etiketleri hazır. Eksik olan bant ve yükleme akışı.

**Bant ne zaman çıkmaz:**
- Telefon değilse. Kontrol: `matchMedia('(pointer: coarse)')` ile kullanıcı tarayıcısında (UA) `Android|iPhone|iPad` geçmesi. iPadOS kendini Mac gibi tanıtır, bu yüzden `Macintosh` artı `navigator.maxTouchPoints > 1` da iPad sayılır.
- Uygulama yüklenip ondan açıldıysa: `matchMedia('(display-mode: standalone)').matches` ya da `navigator.standalone === true` (iOS).
- Capacitor telefon uygulamasının içindeyse: `Capacitor.isNativePlatform()`.
- Kullanıcı kapattıysa. Kapatma tarihi `localStorage` içinde `halka.installDismissedAt` anahtarına yazılır, bant 14 gün boyunca tekrar çıkmaz. "Zaten yükledim" seçeneği bandı kalıcı olarak kapatır.

**Android (Chrome, Edge, Samsung Internet):**
1. Tarayıcı, uygulama yüklenebilir durumdayken `beforeinstallprompt` olayını gönderir. Olayı `e.preventDefault()` ile tut ve sakla, bandı ancak bu olay geldikten sonra göster. Uygulama zaten yüklüyse Chrome bu olayı hiç göndermez, yani "yüklüyse çıkmasın" kuralı kendiliğinden sağlanır.
2. "İndir" butonuna basılınca `savedEvent.prompt()` çağır, sonra `await savedEvent.userChoice`. Sonuç `accepted` ise bandı kapat.
3. `appinstalled` olayı gelince bandı kapat ve `halka.installed = 1` yaz.
4. Olay hiç gelmezse (Firefox ya da desteklemeyen başka bir tarayıcı) bant çıkmaz. Kurulum ancak elle mümkün olduğu için bandı zorlama.

**iPhone ve iPad (Safari, ayrıca iOS 16.4+ üzerinde Chrome ve Edge):**
- Apple'ın kurulumu başlatacak bir API'si yok, bu yüzden bant kısa adımları gösterir. Talimat şöyle: "Paylaş butonuna (kare ve yukarı ok) dokun → **Ana Ekrana Ekle** → **Ekle**". Safari'de Paylaş butonu altta, Chrome'da adres çubuğunun sağında. Talimatın yanına küçük bir paylaş ikonu koy.
- Instagram, WhatsApp ya da Telegram'ın uygulama içi tarayıcısında ana ekrana ekleme menüsü yok. UA'da `Instagram|FBAN|FBAV|WhatsApp|Telegram` geçiyorsa talimat yerine "Safari'de aç" mesajı göster.
- Ana ekrandan açılan uygulamanın depolaması Safari'den ayrıdır. Bu yüzden Safari tarafında uygulamanın yüklü olup olmadığı bilinemez; bandın tekrar çıkmasını yalnızca kapatma kaydı ve "Zaten yükledim" seçeneği engeller.

**Dikkat: Cloudflare Access.** Site şu an Cloudflare Access arkasında. Tarayıcı manifest dosyasını çerezsiz isterse Access giriş sayfasına yönlendirir ve uygulama "yüklenemez" görünür. Bunu önlemek için `index.html` içinde `<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">` kullan. Burak'ın bilmesi gereken bir şey daha var: iPhone'da ana ekrandan açılan uygulama ilk açılışta Access'e tekrar giriş isteyebilir.

**Nereye yazılır:** `web/src/ui/InstallBanner.jsx` (bileşen) ve `web/src/core/install.js` (algılama ve olay mantığı). Bant `App.jsx` içinde, giriş yapılmış ve yapılmamış ekranların ikisinde de bir kez gösterilsin. Tasarım için `frontend-design` ve `impeccable` skill'lerini kullan; görünüm mevcut temaya ve koyu moda uysun.

**Nasıl kontrol edilir:**
- Android Chrome'da Chrome DevTools → Application → Manifest bölümünde "Installability" hatası olmamalı.
- Gerçek bir Android telefonda: bant çıkmalı, kurulum yapılabilmeli, kurulduktan sonra bant bir daha çıkmamalı.
- iPhone Safari'de talimat çıkmalı. Ana ekrandan açılınca bant çıkmamalı.
- Bilgisayarda bant hiç çıkmamalı.

### 2. Dürtme bildirimi (Web Push), bildirim izni alındıktan sonra (Burak'tan, Yiğit'e, 1'den sonra)

**Amaç:** Biri seni dürttüğünde telefonuna bildirim gelsin. Bildirim izni sadece kullanıcı bir butona bastığında istensin. İzin verilmediyse ya da "Arkadaşlar" bildirimi kapalıysa hiçbir şey gönderilmesin.

**Şu anki durum:** Dürtmeler veritabanına kaydediliyor ve ekranda gösteriliyor (`circle/news`). `NotificationsPage.jsx` sadece tercihleri kaydediyor ve "henüz hazır değil" yazıyor. Gönderim kısmı hiç yok.

**Platform kısıtları:**
- **Android Chrome:** Web Push hem sekmede hem yüklü uygulamada çalışır.
- **iPhone:** Web Push sadece **ana ekrana eklenmiş** uygulamada çalışır (iOS 16.4+), Safari sekmesinde çalışmaz. Safari'deyken izin butonu yerine "Bildirimler için önce ana ekrana ekle" mesajı göster. Bu yüzden 1. görev önce bitmeli.
- **Her iki platform:** `Notification.requestPermission()` mutlaka bir dokunmayla tetiklenmeli. Sayfa açılırken izin isteme; iOS buna izin vermez, Chrome da bu tür istekleri sessizce bastırır.

**Yapılacaklar:**
1. **Service worker:** `web/public/sw.js` dosyası, `main.jsx` içinde `navigator.serviceWorker.register('/sw.js')` ile kaydedilir.
   - `push` olayında `self.registration.showNotification(title, { body, icon: '/icon-192.png', data: { url } })` çağrılır.
   - `notificationclick` olayında açık bir pencere varsa ona odaklanılır, yoksa `clients.openWindow(url)` çağrılır.
2. **VAPID anahtarları:** `npx web-push generate-vapid-keys` ile üretilir. `.env.example` dosyasına `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` ve `VAPID_SUBJECT="mailto:..."` eklenir, `config.js` içinde okunur. Anahtarlar boşsa push sessizce kapalı kalır, uygulama çökmez. **Sunucudaki `.env` dosyasına gerçek anahtarları Burak ekler.** Anahtarları repoya koyma.
3. **Veritabanı:** `schema.sql` dosyasına bir `push_subscriptions` tablosu eklenir: `user_id` (kullanıcı silinince kaydı da silinir), `endpoint` (benzersiz), `p256dh`, `auth`, `created_at`. `IF NOT EXISTS` ile yazılır, diğer tablolar gibi RLS açık olur ve politika eklenmez. Bunu yazarken `postgres-best-practices` skill'ini kullan.
4. **Sunucu:**
   - `web-push` paketi eklenir.
   - `application/ports.js` dosyasına bir `PushSender` sözleşmesi eklenir, gerçek gönderim `infrastructure/push/` altına yazılır, testler için `server/test/fakes.js` içine sahte bir sürüm konur.
   - Uçlar: `GET /api/push/key` (açık anahtar), `POST /api/push/subscribe`, `DELETE /api/push/subscribe`.
   - Hesap silinince ve çıkış yapılınca o cihazın aboneliği de silinir.
5. **Dürtme:** `circleUseCases.poke` içinde dürtme kaydedildikten sonra, alıcının `notifCircle` tercihi açıksa bütün aboneliklerine şu gönderilir:
   - başlık: "{Ad} seni dürttü"
   - metin: "Alışkanlıklarını yapma zamanı."
   - adres: `/arkadaslar`

   Push servisi 404 ya da 410 dönerse abonelik silinir. Push gönderimi başarısız olsa bile dürtme başarılı sayılır; gönderim isteği bekletmez.
6. **İzin akışı:** "Arkadaşlar" anahtarı `NotificationsPage` sayfasında açılınca:
   1. `Notification.requestPermission()` çağrılır.
   2. İzin verilirse `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` ile abonelik alınır ve sunucuya gönderilir.
   3. İzin reddedilirse anahtar kapalı kalır ve "Tarayıcı ayarlarından bildirime izin ver" uyarısı gösterilir.

   Sayfadaki "henüz hazır değil" yazısı, Arkadaşlar bildirimi için kaldırılır.
7. **Testler:** Önce test yazılır (`superpowers:test-driven-development`). Sahte `PushSender` ile şu durumlar test edilir: tercih açıksa gönderiliyor, kapalıysa gönderilmiyor, 410 dönünce abonelik siliniyor, push hatası dürtmeyi bozmuyor.
8. **Güvenlik:** Bitirmeden önce `security-audit` ile değişiklik incelenir. Bir kullanıcı başkasının aboneliğini silememeli; endpoint adresi doğrulanmalı.

**Kapsam dışı:** Capacitor telefon uygulamalarında bildirim farklı yoldan çalışır (FCM/APNs ve `@capacitor/push-notifications`), o ayrı bir görev. Sabah, seri ve akşam hatırlatmaları da sonra gelecek; ama aynı altyapıyı kullanacakları için bu işi onlara uygun kur.

---
