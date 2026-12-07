# Yapılacaklar

Herkes kendi alanının bölümünden iş alır (alanlar CLAUDE.md'de). Biten görevi listeden sil. Her bölümde en önemli iş en üstte durur.

- **Frontend:** Yiğit, Kaan
- **Backend:** Muhammet, Caner
- **DevSecOps:** Burak

Ayrıntılı görev tarifleri (1 ve 2) en altta.

---

## Frontend (Yiğit, Kaan)

Numaralar 2026-12-07 kod taramasından (4 ajan, sayfa sayfa). Küçük numara daha önemli.

- [ ] **#1** Bugün ekranı gece yarısından sonra eski günde kalıyor: uygulama arka planda kalıp sabah açılınca dünkü liste görünüyor ve işaretlemeler düne yazılıyor. Uygulama öne gelince ve gün değişince yeniden yükle. _(Claude yapıyor)_
- [ ] **#8** Odak: "Bitti/Bitmedi" cevabı seans kaydı dönmeden basılırsa kayboluyor; 24 saatten eski seans sessizce kaydedilmiyor; iki sekmede aynı seans iki kez sayılıyor; süre değişince geçen süre siliniyor. Hata olursa göster. _(Claude yapıyor)_
- [ ] **#12** "Bugün" cihaz saatinden hesaplanıyor: 21 günlük program (`programData`, `ProgramPage`), proje tarihleri (`activityMeta`, `Workspace`), Gelişim yıl başlığı, hatırlatıcı, `TodayPage` ilk gün ipucu, `HabitDetailPage` ay etiketi. Sunucunun `today` değerini kullan (gerekirse backend'den iste).
- [ ] **#13** Sessizce yutulan hatalar: alışkanlık silme (`HabitDetailPage`, başarısız olsa da sayfa kapanıyor), kriz notu ve kaydı (`CravingPage`), profil özeti (`ProfilePage`; Apple hesabına şifre soruluyor), `ChainPage`, `ProgressPage`, `HabitsPage`, `ArchivePage`, `StreakBrokenPage`, kategori penceresi, `WidgetPage`, `FocusPage`. Hata mesajı ve "tekrar dene" göster.
- [ ] **#16** Oyun ekranı oyun silinmiş ya da yüklenemiyorsa bile 3 saniyede bir sormaya devam ediyor. 4xx'te dur ve "oyun bitti" göster; sıra sende değilken aralığı uzat.
- [ ] **#21** Proje sayfası açılınca 50 paylaşımın tüm fotoğrafları birden iniyor (~25 MB). Fotoğraf göründüğünde ya da dokununca insin; 10–20 paylaşım göster, "daha fazla" ekle.
- [ ] **#24** Yoklamalar CLAUDE.md'ye uymuyor: `TabsLayout` ve Arkadaşlar 30 sn, proje sayfası 20 sn. 60 sn'ye çıkar ve her `usePoll`'un yanına maliyetini yaz.
- [ ] Mobilde "Uygulamayı indir" bandı. Tarifi aşağıda (1).
- [ ] Dürtme bildirimi büyük ölçüde yapıldı (service worker, abonelik, gönderim). Tarifteki (2) adımlarla karşılaştır, eksik kalanı tamamla ya da bu satırı sil.
- [ ] Kayıt ekranındaki "Kullanım Koşulları" ve "Gizlilik" yazıları gerçek sayfalara bağlansın (App Store için de gerekli).

## Backend (Muhammet, Caner)

- [ ] **#6** Gruptan ayrılınca biten oyunlar da siliniyor (skor ve maç geçmişi kayboluyor). Yalnızca aktif oyunları kapat, temizliği tek transaction'da yap, ayrılanın davet kodlarını iptal et. Hesap silme de tek transaction'da olsun. _(Claude yapıyor)_
- [ ] **#7** Bahçe ekranındaki genel seri her 1 Ocak'ta sıfırlanıyor (`progressUseCases.chain` yalnızca yılbaşından beri okuyor). Bugün ekranındaki seriyle aynı hesabı kullan. _(Claude yapıyor)_
- [ ] **#10** "En fazla N" kuralları yalnızca JS'te: 10 aktif alışkanlık, 3 aktif proje, aynı türden tek aktif oyun. Aynı anda gelen iki istek sınırı aşıyor. Veritabanında zorla (kilit + sayım tek transaction'da ya da unique index) ve N / N+1 testi yaz. _(Claude yapıyor)_
- [ ] **#11** Toplu alışkanlık ekleme (`createMany`) tek transaction'da değil ve kategori adı doğrulaması ilk kayıttan sonra çalışıyor; yarısı eklenip Kütüphane akışı tıkanıyor. Önce hepsini doğrula, sonra tek transaction'da yaz. _(Claude yapıyor)_
- [ ] **#14** Yanlış hata türleri: bulunamadı / senin değil için `NotFoundError` (404) kullan (alışkanlık, oyun, proje, odak seansı); zaten var için `ConflictError` (odak testi); çok fazla için `TooManyRequestsError` (alışkanlık sınırı).
- [ ] **#19** Profil özeti her açılışta tüm geçmişi JS'e çekip sayıyor (`habits.logs` 2000'den beri, `cravings.listAll`, `focus.listAll`). Sayıları SQL'de hesapla; `findById` yerine gereken kolonları oku.
- [ ] **#20** Gelişim ve arşiv 400–1100 günlük kaydı JS'e çekiyor; arşivdeki alışkanlıklar da her gün için tek tek dolaşılıyor. Günlük toplamları SQL'de al, arşiv listesini sayfala, `HabitsPage` yalnızca arşiv sayısını istesin.
- [ ] **#22** Index kullanamayan sorgular: "o gün" filtreleri `(created_at at time zone ...)::date` (kriz, odak) ve `gamesWaiting` (her 30 sn çalışıyor). Tarih aralığına çevir; `games(turn) where status = 'active'` index'i ekle.
- [ ] **#23** Oyun geçmişi sorguları sınırsız ve her yenilemede çalışıyor (`finishedBetween`, `finishedIn`, `soloResults`). Galibiyetleri SQL'de say.
- [ ] Şemaya `CHECK` kısıtları (kind, measure, frequency, status, outcome, kriz türü, odak dakikası, test puanı) ve eksik indeksler (`games.circle_id`, `circle_invites.circle_id`, `habits.category_id`) ekle.
- [ ] Arkadaş grubu, kriz ve odak use case'lerine test yaz: üye sınırı, davet süresi, dürtme sınırı, ayrılınca temizlik, seans doğrulama.

## DevSecOps (Burak)

- [ ] **#2** Girişte zamanlama farkı hesabın var olup olmadığını ele veriyor (bilinmeyen e-postada bcrypt çalışmıyor). Her durumda karşılaştırma yap. Kayıt ekranı da "bu e-posta ile hesap var" diyor; bilinçli karar ver. _(Claude yapıyor)_
- [ ] **#3** Giriş, şifre değiştirme ve hesap silmede yalnızca IP başına sınır var. E-posta ve kullanıcı başına sınır ekle; ad ve fotoğraf değiştirmeye de sınır koy. _(Claude yapıyor)_
- [ ] **#4** Davet kodu 4 karakter (~923 bin olasılık), saatte 10 kod üretilebiliyor, 48 saat geçerli. Kodu 6 karaktere çıkar, kullanıcı başına katılma/önizleme sınırı ekle, gruptaki açık davet sayısını sınırla. Davet bağlantı olarak paylaşılsın; kullanıcı kod yazmak zorunda kalmasın. _(Claude yapıyor)_
- [ ] **#5** Ortak proje yazma uçlarında (proje aç/düzenle/sil, görev, paylaşım, beğeni) hiç sınır yok; paylaşım 500 KB fotoğraf taşıyabiliyor. İstek sınırı ve kullanıcı başına paylaşım sınırı ekle. _(Claude yapıyor)_
- [ ] **#9** Alışkanlık, kategori, kriz, odak ve odak testi yazma uçlarında kullanıcı başına istek sınırı yok. Kategori sayısının üst sınırı yok; arşivleyip yeniden açarak sınırsız alışkanlık oluşuyor. Sınırları `domain/`'e koy, veritabanında zorla. _(Claude yapıyor)_
- [ ] **#15** Ara veren üyenin bugün işlerini kapatıp kapatmadığı (`closedToday`, `closedCount`) `/api/circle` cevabında gidiyor. Ara verenlerde gönderme.
- [ ] **#17** Oturum anahtarı 30 gün geçerli, `localStorage`'da duruyor, çıkışta sunucuda iptal edilmiyor; CSP ve HSTS başlıkları yok. Çıkışta `token_version` artır, CSP/HSTS ekle, süreyi kısaltmayı düşün. Üretimde SMTP yoksa sıfırlama bağlantıları loglara yazılmasın.
- [ ] **#18** Veritabanı bağlantısı sertifikayı doğrulamıyor (`rejectUnauthorized: false`). Supabase CA sertifikasını ekleyip doğrulamayı aç.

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
