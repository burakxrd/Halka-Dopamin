# Yapılacaklar

Herkes kendi alanının bölümünden iş alır (alanlar CLAUDE.md'de). Biten görevi listeden sil. Her bölümde en önemli iş en üstte durur.

- **Frontend:** Yiğit, Kaan
- **Backend:** Muhammet, Caner
- **DevSecOps:** Burak

Ayrıntılı görev tarifleri (1 ve 2) en altta.

Her maddenin başında onu kimin yapacağı yazıyor. Kendi adının olduğu işi al; bitince satırı sil. Biri boşta kalırsa alanındaki diğer kişinin işinden alabilir, PR açıklamasında yazsın.

---

## Frontend (Yiğit, Kaan)

Numaralar 2026-12-07 kod taramasından (4 ajan, sayfa sayfa). Küçük numara daha önemli.

- [ ] **Yiğit:** **#12** "Bugün" cihaz saatinden hesaplanıyor: 21 günlük program (`programData`, `ProgramPage`), proje tarihleri (`activityMeta`, `Workspace`), Gelişim yıl başlığı, hatırlatıcı, `TodayPage` ilk gün ipucu, `HabitDetailPage` ay etiketi. Sunucunun `today` değerini kullan (gerekirse backend'den iste).
- [ ] **Kaan:** **#13** Sessizce yutulan hatalar: alışkanlık silme (`HabitDetailPage`, başarısız olsa da sayfa kapanıyor), kriz notu ve kaydı (`CravingPage`), profil özeti (`ProfilePage`; Apple hesabına şifre soruluyor), `ChainPage`, `ProgressPage`, `HabitsPage`, `ArchivePage`, `StreakBrokenPage`, kategori penceresi, `WidgetPage`, `FocusPage`. Hata mesajı ve "tekrar dene" göster.
- [ ] **Yiğit:** **#16** Oyun ekranı oyun silinmiş ya da yüklenemiyorsa bile 3 saniyede bir sormaya devam ediyor. 4xx'te dur ve "oyun bitti" göster; sıra sende değilken aralığı uzat.
- [ ] **Kaan:** **#24** Yoklamalar CLAUDE.md'ye uymuyor: `TabsLayout` ve Arkadaşlar 30 sn, proje sayfası 20 sn. 60 sn'ye çıkar ve her `usePoll`'un yanına maliyetini yaz.
- [ ] **Yiğit:** Mobilde "Uygulamayı indir" bandı. Tarifi aşağıda (1).
- [ ] **Yiğit:** Dürtme bildirimi büyük ölçüde yapıldı (service worker, abonelik, gönderim). Tarifteki (2) adımlarla karşılaştır, eksik kalanı tamamla ya da bu satırı sil.
- [ ] **Kaan:** Kayıt ekranındaki "Kullanım Koşulları" ve "Gizlilik" yazıları gerçek sayfalara bağlansın (App Store için de gerekli).
- [ ] **Yiğit:** Pencerelerin üst sağ düğmesi üç ayrı adla çıkıyor: "Bitti" (Teslimler), "Kapat" (iki adımlı giriş), "Vazgeç" (teslim formu). Tek bir kurala bağla (UI/UX testi, 2026-12-14).
- [ ] **Yiğit:** Ödev takibinde uzun ad ve uzun ödev metniyle taşma denenemedi (adlar ilk isme kısalıyor, ödev metni 120 karakterle sınırlı). 120 karakterlik ödev metni ve uzun ilk isimle (ör. "Muhammedemirhan") telefon boyutunda ödev satırını, Teslimler penceresini ve üye listesini kontrol et (UI/UX testi, 2026-12-14).
- [ ] **Yiğit:** Odak zamanlayıcısı (UI/UX taraması, 2026-12-15): (a) uygulama arka plandayken süre bitince titreşim/ses yok, ekran "Süre bitince telefonun titrer" diyor; süre bitişine yerel bildirim kur, durdur/bitir/sıfırla'da iptal et (web'de metni "Uygulama açıkken…" yap). (b) Seans sürerken süre değişince geçen dakikalar kayboluyor; `startedAt`'ı koru ya da seans sürerken süre seçiciyi gizle. (c) "Seansı Bitir" tek dokunuşla bitiriyor; onay iste, 1 dakikadan kısaysa kaydetmeden sıfırla.
- [ ] **Yiğit:** Oyunda "Yeniden Oyna" grup kimliği göndermiyor; iki arkadaş birden çok grupta ortaksa skor yanlış gruba yazılabilir. Arkadaşlar/WordStart'tan `circleId`'yi taşı ya da oyun cevabından al (UI/UX taraması, 2026-12-15).
- [ ] **Kaan:** Ortak `Sheet` penceresi: Escape ile kapanmıyor, açılınca odak içeri gitmiyor, kapanınca geri gelmiyor; Android geri tuşu pencereyi değil sayfayı kapatıyor. İç içe pencerelerde yalnızca en üsttekini kapat. `FocusPage`'deki elle kopyalanmış `TaskSheet`'i `Sheet` ile değiştir (UI/UX taraması, 2026-12-15).
- [ ] **Kaan:** Çift dokunmada iki istek giden düğmeler: alışkanlık detayında Arşivle ve Kalıcı Olarak Sil, Arşiv'de Geri Getir, seri onarımı, alışkanlık formunda kategori Ekle, Kütüphane üstündeki "Bitti", Arkadaşlar'da davet oluştur / oyun başlat, oyunda Yeniden Oyna. Ayrıca Bugün'deki "Sıradaki" kutusuna hızlı iki dokunuş iki alışkanlığı birden işaretliyor (UI/UX taraması, 2026-12-15).
- [ ] **Kaan:** Durum ve hata gösterimi (UI/UX taraması, 2026-12-15): hafta penceresi yüklenirken ve hata olunca boş liste gösteriyor; Kütüphane aramasında sonuç yoksa boş alan kalıyor ("Sonuç yok" + "Kendin oluştur"); Kütüphane ve alışkanlık formunda hata mesajı düğmeden uzakta; form "belirli günler"de gün seçilmeden kaydetmeye izin veriyor; miktar penceresi Kaydet'i nedenini söylemeden kapatıyor; odak testi yüklenirken boş ekran, hata olunca sessizce ana sayfaya dönüyor; Yapılanlar süzgecinde ilk arama hata verirse "Aranıyor…" sonsuza dek kalıyor.
- [ ] **Yiğit:** 44 px'ten küçük dokunma alanları (görünüş aynı kalabilir, dokunma alanı büyüsün): `.step-btn`, `.add-btn`, `.shield`, `.checkbox`, `.today-date`, `.note-btn`, `.time-input`, `.cam`, tarih seçicideki ✕, "Bugün'e Dön", ekran süresi bekleme düğmeleri, programdaki "Geri Al" (UI/UX taraması, 2026-12-15).
- [ ] **Yiğit:** Açık temada kontrast: `--sub2` küçük metinde ~3.8:1 (mini istatistik etiketleri, odak testi notları), programdaki kırmızı "Programa Ara Ver" ve "Ara Ver" düğmesi. Metinde `--sub` / `--red-text` kullan (UI/UX taraması, 2026-12-15).
- [ ] **Kaan:** Küçükler (UI/UX taraması, 2026-12-15): alışkanlık detayının geri bağlantısı hep Alışkanlıklar'a gidiyor (Gelişim'den gelince oraya dönmeli); profildeki E-posta satırında ok var ama yalnızca "yakında" diyor; ödev teslim penceresi grubun kendi kelimesi yerine hep "Aynı görev için" yazıyor.

## Backend (Muhammet, Caner)

- [ ] **Muhammet:** **#14** Yanlış hata türleri: bulunamadı / senin değil için `NotFoundError` (404) kullan (alışkanlık, oyun, odak seansı; proje ve paylaşım 2026-12-14'te yapıldı); zaten var için `ConflictError` (odak testi). (Alışkanlık, proje, kategori sınırları 2026-12-07'de `TooManyRequestsError` oldu.)
- [ ] **Muhammet:** **#19** Profil özeti her açılışta tüm geçmişi JS'e çekip sayıyor (`habits.logs` 2000'den beri, `cravings.listAll`, `focus.listAll`). Sayıları SQL'de hesapla; `findById` yerine gereken kolonları oku.
- [ ] **Muhammet:** **#20** Gelişim ve arşiv 400–1100 günlük kaydı JS'e çekiyor; arşivdeki alışkanlıklar da her gün için tek tek dolaşılıyor. Günlük toplamları SQL'de al, arşiv listesini sayfala, `HabitsPage` yalnızca arşiv sayısını istesin.
- [ ] **Caner:** **#22** Index kullanamayan sorgular: "o gün" filtreleri `(created_at at time zone ...)::date` (kriz, odak) ve `gamesWaiting` (her 30 sn çalışıyor). Tarih aralığına çevir; `games(turn) where status = 'active'` index'i ekle.
- [ ] **Caner:** **#23** Oyun geçmişi sorguları sınırsız ve her yenilemede çalışıyor (`finishedBetween`, `finishedIn`, `soloResults`). Galibiyetleri SQL'de say.
- [ ] **Muhammet:** Şemaya `CHECK` kısıtları (kind, measure, frequency, status, outcome, kriz türü, odak dakikası, test puanı) ve eksik indeksler (`games.circle_id`, `circle_invites.circle_id`, `habits.category_id`) ekle.
- [ ] **Caner:** Arkadaş grubu, kriz ve odak use case'lerine test yaz: üye sınırı, davet süresi, dürtme sınırı, ayrılınca temizlik, seans doğrulama.
- [ ] **Muhammet:** Bugün panosu için verisi olmayan kutular: Su (günlük ml + hedef), Ruh hali (günde bir, 5 seçenek), Adım ve Uyku (telefondan izinle; web'de yok), Ekran süresi özeti. Her biri için tablo/uç nokta ve günlük sınır; kutular `web/src/features/tabs/todayBlocks.jsx`'e eklenecek (Yiğit'ten, 2026-12-09).
- [ ] **Caner:** Grubu olmayan kullanıcı Bugün sayfasını açınca `GET /api/circle/activities` 400 dönüyor ("Henüz bir arkadaş grubunda değilsin."), konsolda hata görünüyor. Boş liste dönsün (UI/UX testi, 2026-12-14).
- [ ] **Caner:** Ödev hatırlatmasında "günde bir kez" kuralı görev başına. Yönetici çok görev açıp her birine hatırlatarak bir öğrenciye saatte 20 bildirim gönderebilir. Öğrenci başına günlük hatırlatma sınırı ekle (ör. günde 3), veritabanında say (güvenlik testi, 2026-12-14).
- [ ] **Caner:** `/circle` cevabına bugün sana destek olan arkadaşların adı eklensin (Bugün'deki Çember kutusu "Ece yanında 💛" yazabilsin; şimdilik yalnızca sayı var).

## DevSecOps (Burak)

- [ ] **Burak:** **#17** (kalan) Oturum anahtarı 30 gün geçerli ve `localStorage`'da. Süreyi kısaltmayı ya da yenileme anahtarına geçmeyi düşün. (Çıkışta sunucuda iptal, CSP/HSTS ve canlıda e-posta loglarının kapanması 2026-12-13'te yapıldı.)
- [ ] **Burak:** Dosya eklerinde PDF/JPEG ile HTML karışımı (polyglot) dosya kabul ediliyor; dosya Supabase adresinden `download=` ile ek olarak iniyor. Canlı Supabase'in `X-Content-Type-Options: nosniff` gönderip göndermediğini ve `download` parametresi silinince dosyayı nasıl sunduğunu kendi test dosyanla kontrol et (güvenlik testi, 2026-12-14, doğrulanmadı).
- [ ] **Burak:** Kayıt e-posta doğrulamadan oturum veriyor ve "bu e-posta ile hesap var" diyerek hesabın varlığını ele veriyor. Kabul mü, kapatılsın mı karar ver (güvenlik testi, 2026-12-14).
- [ ] **Burak:** **#18** (kalan) Doğrulama kodu hazır. Supabase CA sertifikasını indir (Project Settings > Database > SSL Configuration > Download certificate), yerelde dene, `server/src/infrastructure/db/supabase-ca.crt` olarak ekle. Dosya gelince doğrulama kendiliğinden açılır (README "Veritabanı sertifikası").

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
