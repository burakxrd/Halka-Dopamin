# Halka UI/UX bulguları (birikimli)

Bu dosya Halka arayüzündeki bütün UI/UX bulgularının tek kaydıdır. Her tarama önce bu dosyayı okur, bilinen bulguları tekrar yazmaz, yalnızca yenilerini ekler ve eskilerin durumunu günceller. Taramanın nasıl yapıldığı `.claude/skills/ui-ux-tarama/SKILL.md`'de, bulguların karşılığı olan kurallar `web/CLAUDE.md`'de (UI-01 … UI-22).

## Nasıl kullanılır

- **Kimlik:** `UX-<alan><sıra>`. Alanlar: 0 önceki taramalar, 1 genel ve tasarım sistemi, 2 giriş ve ilk açılış, 3 Bugün, 4 alışkanlıklar, 5 gelişim/odak/sakinlik, 6 gruplar/oyunlar/sınıflar, 7 profil/ayarlar/ödemeler. Yeni bulgu, alanındaki en büyük numaradan sonra gelir. Kimlik asla yeniden kullanılmaz.
- **Önem:** Kritik (veri kaybı, kullanıcı takılıyor, özellik kullanılamıyor) · Yüksek (çok kullanıcıyı şaşırtır ya da zarar verir) · Orta (fark edilen sürtünme ya da tutarsızlık) · Düşük (cila).
- **Durum:** `Açık` · `Düzeltildi (tarih, #PR)` · `Yapılmayacak (neden)` · `Kısmen (ne kaldı)`. Bir bulguyu düzelten PR, durumu aynı PR'da günceller. Bulgu silinmez; geçmiş kalsın.
- **Doğrula:** "cihazda doğrula" yazanlar koddan çıkarıldı ama telefonda denenmedi. Telefonda deneyen kişi sonucu bulgunun altına yazar.
- **Kural:** her bulgu `web/CLAUDE.md`'deki bir kurala bağlı. Aynı türden yeni bir hata çıkarsa önce kural mı eksik diye bak.

## Tarama geçmişi

| Tarih | Kim | Yöntem | Sonuç |
|---|---|---|---|
| 2026-12-07 | Burak + Claude | Kod taraması, 4 ajan, sayfa sayfa | TODO.md #12, #13, #24 |
| 2026-12-14 | Burak + Claude | UI/UX ve güvenlik testi | TODO.md Frontend maddeleri |
| 2026-12-15 | Burak + Claude | UI/UX taraması | TODO.md Frontend maddeleri |
| 2026-12-18 | Burak + Claude | Kod tabanlı derin tarama, 8 paralel ajan (alan başına bir), main `fee3964` | Önceki maddeler bu dosyaya taşındı (UX-001…013), 159 yeni bulgu |

2026-12-18 taraması kodu okuyarak yapıldı; uygulama telefonda çalıştırılmadı. Bir sonraki tarama bulguları telefonda (iPhone, 375 pt, büyük yazı, VoiceOver, uçak modu) doğrulamalı.

## Özet (2026-12-21)

| Önem | Açık ya da kısmen | Düzeltildi |
|---|---|---|
| Kritik | 1 | 2 |
| Yüksek | 20 | 8 |
| Orta | 87 | 7 |
| Düşük | 47 | 0 |
| Toplam | 155 | 17 |

**Önce bunlar** (kullanıcıyı en çok etkileyenler):
1. UX-102 Telefon uygulamasında bildirimler hiç çalışmıyor.
2. UX-303 / UX-701 Bir Bugün kutusunu kaldırmak özelliği erişilmez yapıyor; modüller gerçekte özelleştirilemiyor.
3. UX-502 / UX-501 / UX-503 (kalan) Odak seansı sayfa dışında bitmiyor, iPhone'da bitiş fark edilmiyor, kayıt yoldayken uygulama kapanırsa seans kayboluyor.
4. UX-105 Dışa aktarma (Excel, verilerimi indir) iPhone'da inmiyor ama "indirildi" diyor.
5. UX-103 / UX-106 Büyük yazı desteği yok; silme düğmelerinde ve kırmızı metinlerde kontrast yetersiz.
6. UX-104 iPhone'da dokunsal geri bildirim yok.
7. UX-109 (kalan) Hatalar yalnızca kaybolan bildirimde gösteriliyor.

1–4 ve 6 yeni Capacitor eklentisi (push, local notifications, filesystem/share, haptics) ve iOS derlemesi gerektirir.

---

## 0. Önceki taramalar (TODO.md'den taşındı)

TODO.md'deki satırlar sahiplerinin iş listesi olarak orada kalır; durumları burada izlenir.

### UX-001 · Orta · Açık · "Bugün" cihaz saatinden hesaplanıyor (#12)
- Yer: `web/src/features/calm/programData.js:1,39`, `calm/ProgramPage.jsx:7,21`, `tabs/ProgressPage.jsx:15,17`, `tabs/TodayPage.jsx:121-122,328`, `ui/DateSelect.jsx:19` · Kural: kök CLAUDE.md "Screens" · İlk: 2026-12-07
- 2026-12-18: alışkanlık detayı düzeltilmiş (`HabitDetailPage.jsx:24,32` ayı sunucudan alıyor); program, Gelişim yılı, Excel başlığı, seri "görüldü" günü ve akşam 20:00 eşiği hâlâ cihaz saatinde.

### UX-002 · Orta · Kısmen · Sessizce yutulan hatalar (#13)
- Yer: `profile/ProfilePage.jsx:282,439,450,477-479`, `focus/FocusPage.jsx:311`, `tabs/TodayPage.jsx:129-130` · Kural: UI-06 · İlk: 2026-12-07
- 2026-12-18: profil özetinde "Tekrar dene" var. Kalan: özet yokken `hasPassword` hâlâ `true` sayılıyor (Apple hesabına şifre sorulabilir), 2FA durumu yutuluyor (bkz. UX-703), odak başlığı yüklenirken ve hatada "0 seans" diyor, seri kontrolü yalnızca `console.error`.

### UX-003 · Orta · Açık · Yoklama aralıkları kurala uymuyor (#24)
- Yer: `tabs/TabsLayout.jsx:32-33` (30 sn), `friends/FriendsPage.jsx:304` (30 sn), `workspace/ActivityPage.jsx:83` (20 sn), `workspace/Workspace.jsx:36` (30 sn) · Kural: kök CLAUDE.md "Performance" · İlk: 2026-12-07
- 2026-12-18: `GroupsPage.jsx:18-30` düzeltilmiş (60 sn, maliyet yorumu var). Ayrıca bkz. UX-602.

### UX-004 · Orta · Kısmen · Hukuki bağlantılar ve Kullanım Koşulları
- Yer: `auth/RegisterForm.jsx:48-57`, `legal/LegalPage.jsx:6` · Kural: UI-08 · İlk: 2026-12-14
- 2026-12-18: KVKK ve Gizlilik gerçek sayfalara gidiyor. Kullanım Koşulları sayfası hiç yok. Bağlantı kayıt formunu siliyor (UX-203). Bkz. UX-216.

### UX-005 · Orta · Açık · Pencerelerin sağ üst düğmesi farklı adlarla
- Yer: `ui/components.jsx:152` (varsayılan "Bitti") ve 68 `Sheet` kullanımı · Kural: UI-05 · İlk: 2026-12-14
- 2026-12-18 sayımı: 49 "Vazgeç", 14 "Bitti" (12'si varsayılan), 4 "Kapat", 1 "Geri/Kapat". Varsayılan "Bitti" bir pencerede veri kaybettiriyor (UX-304). Kök neden UX-111.

### UX-006 · Düşük · Kısmen · Uzun adlar ve 300 karakterlik ödev metni taşabilir
- Yer: `classes/Homework.jsx:170` (Teslimler listesinde `minWidth:0`/`overflowWrap` yok) · Kural: UI-01 · İlk: 2026-12-14
- 2026-12-18: ödev satırı (`Homework.jsx:54-58`) ve üye listesi (`ClassPage.jsx:145`) korunuyor. Telefonda doğrula. Bkz. UX-423.

### UX-007 · Yüksek · Düzeltildi (2026-12-21, #217) · Odak süresi arka planda bitince haber yok
- Yer: `focus/FocusPage.jsx:302-303` · Kural: UI-14 · İlk: 2026-12-15
- 2026-12-18: yerel bildirim kodu yok. Ön planda da iPhone'da titreşim yok (UX-501), sayfa dışında sayaç duruyor (UX-502).

### UX-008 · Orta · Açık · Ortak `Sheet`: Escape, odak yönetimi, Android geri tuşu
- Yer: `ui/components.jsx:152-183` · Kural: UI-16 · İlk: 2026-12-15
- 2026-12-18: tuş dinleyicisi, odak taşıma, kapanınca odağı geri verme ve Capacitor `backButton` işleyicisi yok. `ui/photo.jsx:45-49,159` Escape'i dinliyor ama `aria-modal` yok ve odak taşımıyor.

### UX-009 · Orta · Açık · Çift dokunmada iki istek (kalan)
- Yer: `friends/FriendsPage.jsx:326` (davet oluştur), `:327-331` (oyun başlat), `:521` (oyun penceresi satırları) · Kural: UI-07 · İlk: 2026-12-15
- 2026-12-18: `WordStart.jsx:263-273` ve `GamePage.jsx:70-82` korunuyor.

### UX-010 · Orta · Açık · Durum ve hata gösterimi (kalan)
- Yer: `habits/LibraryPage.jsx:135`, `habits/HabitFormPage.jsx:287` (hata düğmeden uzakta), `tabs/TodayPage.jsx:665` (miktar penceresi değeri sessizce sınırlayıp kapanıyor), `focusTest/FocusTestPage.jsx:274,298` (yüklenirken boş, hatada sessizce ana sayfaya), `workspace/ActivityPage.jsx:285-293` (hata yazısının altında "Aranıyor…" kalıyor) · Kural: UI-06, UI-07 · İlk: 2026-12-15

### UX-011 · Orta · Açık · 44 px'ten küçük dokunma alanları (ilk liste)
- Yer: `ui/theme.css:404` `.step-btn` 36, `:441` `.add-btn` 32, `:352` `.shield` 32, `:498` `.checkbox` 26, `:885` `.today-date` 28, `:267` `.note-btn` 32, `:414` `.time-input` 34, `:750` `.cam` 30, `DateSelect.jsx:53` ✕, `TodayPage.jsx:597` "Bugün'e dön", `ProgramPage.jsx:104` "Geri al" · Kural: UI-04 · İlk: 2026-12-15
- 2026-12-18: ekran süresi bekleme düğmeleri artık yok (sayfa "Yakında" listesi), bu kısım geçersiz. Takvim seçicideki `.time-input` 44 px'e çıkmış (`:806`). Yeni yerler UX-134'te.

### UX-012 · Orta · Kısmen · Açık temada kontrast
- Yer: `calm/ProgramPage.jsx:162` (kırmızı "Programa ara ver" metni), `:172` (kırmızı zeminde beyaz "Ara ver", 3.55:1) · Kural: UI-02 · İlk: 2026-12-15
- 2026-12-18: `--sub2` düzeltilmiş (`theme.css:39`, beyazda 5.6:1). Kırmızı düğmeler açık; aynı sorun 40'tan fazla yerde (UX-106).

### UX-013 · Düşük · Açık · Küçükler: alışkanlık detayının geri bağlantısı, "Aynı görev için"
- Yer: `habits/HabitDetailPage.jsx:18,40,48,63,73,84` (yalnızca `from === 'today'` tanınıyor; Gelişim `ProgressPage.jsx:576` state göndermiyor), `classes/Homework.jsx:196` (`wordsFor(...).task` kullanılmıyor) · Kural: UI-10, UI-17 · İlk: 2026-12-15
- 2026-12-21: geri bağlantısı düzeltildi; Gelişim satırları `from: 'progress'` gönderiyor, detayın geri bağlantısı geçmişten Gelişim'e dönüyor ve seçili dönem korunuyor. "Aynı görev için" (`Homework.jsx`) hâlâ açık.

---

## 1. Genel ve tasarım sistemi

### UX-101 · Kritik · Düzeltildi (2026-12-20, #207) · Kamera izin metni yok, "Fotoğraf çek" iPhone'da uygulamayı kapatabilir
- Yer: `web/ios/App/App/Info.plist` (hiç `*UsageDescription` yok), `workspace/ActivityPage.jsx:938,946` (`capture="environment"`), `profile/ProfilePage.jsx:70` · Kural: UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: iOS kamera izni isterken açıklama metni bulamazsa uygulamayı kapatır. Olsa bile Türkçe bir açıklama yok.
- Düzeltme: `NSCameraUsageDescription` (gerekiyorsa `NSPhotoLibraryAddUsageDescription`) ekle, Türkçe yaz ("Paylaşımına fotoğraf eklemek için kamerayı kullanırız."), `tr.lproj/InfoPlist.strings` içine de koy.

### UX-102 · Kritik · Açık · Telefon uygulamasında bildirimler hiç çalışmıyor, kullanıcıya yanlış tarif veriliyor
- Yer: `core/push.js:4-5,9-13,44-50`, `profile/NotificationsPage.jsx:51-60`, `profile/ProfilePage.jsx:376` · Kural: UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Bildirim yalnızca Web Push (`serviceWorker` + `PushManager`). iOS WKWebView'da bunlar yok; App Store'dan inen uygulama "Safari › Paylaş › Ana Ekrana Ekle ile kur" diyor, Profil "İzin verilmedi" yazıyor. Dürtme, ödeme ve hatırlatıcı bildirimleri gelmiyor.
- Düzeltme: `Capacitor.isNativePlatform()` iken `@capacitor/push-notifications` (APNs) kullan, cihaz belirtecini sunucuya kaydet. "Ana Ekrana Ekle" ipucunu yalnızca tarayıcıdaki iPhone Safari'de göster.

### UX-103 · Yüksek · Açık · Büyük yazı (Dynamic Type) hiç yansımıyor, sabit yükseklikler yazıyı keser
- Yer: `ui/theme.css:15-21` (bütün `--fs-*` px), `:185` `.input` 54, `:204` `.btn` 54, `:239` `.segmented` 36, `:260` `.pill` 46 + nowrap, `:863` `.glass-tabbar` 64, `web/capacitor.config.json` · Kural: UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: iPhone'da metin büyütülse de Halka küçük kalıyor; az gören kullanıcı okuyamıyor. Büyütülürse sabit yükseklikli düğmeler yazıyı keser.
- Düzeltme: `--fs-*`'yi `rem` yap, kökü iOS metin boyutuna bağla (`font: -apple-system-body` ya da TextZoom eklentisi). Metin taşıyan öğelerde `height` yerine `min-height`.

### UX-104 · Yüksek · Düzeltildi (2026-12-21, #213) · iPhone'da hiçbir dokunsal geri bildirim yok
- Yer: `tabs/TodayPage.jsx:156,170`, `tabs/HabitRow.jsx:39,83,105,149`, `tabs/todayLayout.jsx:318`, `moments/CelebrationPage.jsx:21`, `focus/FocusPage.jsx:302`, `habits/useDragSort.js:43,66` · Kural: UI-14 · İlk: 2026-12-18
- Sorun: Bütün titreşimler `navigator.vibrate`; WebKit'te yok. Tamamlama, halka dolması, uzun basışın "tuttu" onayı ve kutlama iPhone'da hissedilmiyor.
- Düzeltme: `@capacitor/haptics` ile tek bir `haptic(kind)` yardımcısı yaz, bütün çağrılar ondan geçsin; web'de `vibrate`'e düşsün.

### UX-105 · Yüksek · Düzeltildi (2026-12-21, #214) · Dışa aktarma iPhone'da inmiyor ama "indirildi" diyor
- Yer: `tabs/ProgressPage.jsx:295,393-398` (Excel), `profile/ProfilePage.jsx:286-301` (Verilerimi indir) · Kural: UI-07, UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: `<a download>` + blob URL WKWebView'da çalışmaz, URL hemen iptal ediliyor. Dosya inmese de başarı bildirimi çıkıyor; KVKK veri taşınabilirliği için yanlış bilgi.
- Düzeltme: Telefonda Filesystem ile yaz, Share ile paylaşım penceresini aç; başarıyı ancak paylaşım bitince göster. Web'de `revokeObjectURL`'u geciktir.

### UX-106 · Yüksek · Düzeltildi (2026-12-21, #233) · Kırmızı metin ve silme düğmeleri düşük kontrastlı, ortak bileşen yok
- Yer: `ui/theme.css:42-44,97,225,1010,1198`; satır içi kırmızı düğme örnekleri `profile/ProfilePage.jsx:183,259`, `habits/HabitsPage.jsx:259,272`, `habits/HabitDetailPage.jsx:183`, `habits/ArchivePage.jsx:139,162`, `habits/BulkSelect.jsx:57`, `tabs/TodayPage.jsx:652`, `classes/ClassPage.jsx:201,318-337`, `profile/TwoFactorSheet.jsx:107`, `payments/PaymentsPage.jsx:202`; kırmızı metin `tabs/todayParts.jsx:27,143`, `reminder/Reminder.jsx:37,123,170`, `tabs/NewsSheet.jsx:59`, `packages/RedeemSheet.jsx:48`, `friends/AddGroupSheet.jsx:143`, `friends/FriendsPage.jsx:492`, `workspace/Workspace.jsx:209`, `workspace/ReportFilter.jsx:210`, `workspace/ActivityPage.jsx:286,409,951,1097`, `classes/Homework.jsx:61`, `games/WordStart.jsx:64` · Kural: UI-02, UI-05, UI-09 · İlk: 2026-12-18
- Sorun: 44 satır içi kırmızı stil. `--red` metin olarak açık zeminde 3.1-3.5:1; #ff3b30 üstünde beyaz yazı 3.55:1 (koyu temada 3.41:1). Kaydırınca çıkan "Sil" ise başka bir kırmızı (#d92d25). Onay pencereleri her ekranda ayrı yazılmış; ortak `Confirm` yalnızca ClassPage'de ve hatada meşgul durumu geri açılmıyor.
- Düzeltme: `--danger-bg` ve `.btn-danger` ekle, `ui/`'ye `ConfirmSheet` koy (başlık, kaybolacaklar, meşgul ve hata durumu), metinde `--red-text` kullan.
- 2026-12-21 (#216): silme düğmeleri `.btn-danger` (`--danger-bg`, beyazla 5.38:1), kırmızı metinler `--red-text`. Kalan: ortak `ConfirmSheet`.
- 2026-12-21 (#230): ortak `ConfirmSheet` `ui/`'de; grup sayfası, ödeme ve hatırlatıcı onayları ona geçti. Kalan: diğer 13 onay penceresi.

### UX-107 · Yüksek · Düzeltildi (2026-12-20, #205) · Giriş ekranlarının ana düğmesi 3.04:1 kontrastlı
- Yer: `ui/theme.css:34` (`--stage-blue` #4294ff), `auth/auth.css:44,81,126`, `auth/twoFactor.css:2,32` · Kural: UI-02 · İlk: 2026-12-18
- Sorun: "Giriş yap", "Hesap oluştur", "Doğrula", "Başla" beyaz 16 px yazıyla #4294ff üstünde; ilk izlenimi veren düğmeler AA'yı geçmiyor.
- Düzeltme: `--stage-blue`'yu 4.5:1 sağlayan bir tona çek (#1f6fe0 civarı); giriş bağlantı rengini (`--link`) `--acc` ile birleştir.

### UX-108 · Yüksek · Düzeltildi (2026-12-20, #205) · Sekme çubuğundaki "yeni" noktası dört görünümde de görünmüyor
- Yer: `ui/theme.css:64-66,871-873,1269-1276`, `ui/glass.jsx:76`, `tabs/TabsLayout.jsx:46` · Kural: UI-02 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Noktanın rengi `--strong-bg`, sekme çubuğunun rengiyle aynı (düz açıkta 1.0:1, düz koyuda 1.09:1). Dürtme ya da sırası gelen oyun hiç fark edilmiyor.
- Düzeltme: `.glass-tabbar` içinde `--tab-dot` tokeni tanımla (zıt renk ya da `--red-text`), dört görünümde 3:1 kontrol et.

### UX-109 · Yüksek · Düzeltildi (2026-12-21, #235) · Bildirim (toast) 4 sn'de kayboluyor, hatalar ve "Geri al" kaçıyor
- Yer: `ui/components.jsx:186-214`, `ui/theme.css:317-318`; 30 yerde `toast(e.message)` (ör. `moments/StreakBrokenPage.jsx:35`, `tabs/TodayPage.jsx:244-249,351-356`, `habits/ArchivePage.jsx:70-84`, `habits/HabitsPage.jsx:139-156`) · Kural: UI-07 · İlk: 2026-12-18
- Sorun: Hata ve "Geri al" 4 sn sonra gidiyor, odak ya da dokunma süreyi durdurmuyor. `role=status` öğesi içerikle birlikte eklendiği için VoiceOver çoğu zaman okumuyor. "Geri al" #0a84ff ile #2c2c2e üstünde 3.82:1; toast koyu temada siyah zeminden ayrılmıyor (1.51:1). Toast (z 25) açık pencerenin (z 20) ve arşivdeki "Sil" çubuğunun üstüne biniyor.
- Düzeltme: Canlı bölgeyi sürekli bağlı tut; hatayı satır içinde kalıcı göster; geri almalı toast en az 8 sn ve odakta dursun; renkleri tokenla 4.5:1 yap; pencere ve seçim çubuğu açıkken toast'ı onların üstüne konumla.
- 2026-12-20 (#206): "Geri Al" 8 sn, dokunma ve odakta duruyor, canlı bölge hep ekranda, düğme rengi 5.7:1. Kalan: hataların yalnızca bildirimde gösterilmesi, koyu temada zeminden ayrılmama, açık pencerenin üstüne binme.
- 2026-12-21 (#227): koyu temada toast kenarlığı (3.6:1); pencere ya da seçim çubuğu açıkken toast onların üstüne binmiyor. Kalan: hataların yalnızca toast'ta gösterilmesi.

### UX-110 · Yüksek · Düzeltildi (2026-12-21, #234) · "Halka doldu" ve "seri" farklı anlamlarda kullanılıyor
- Yer: `tabs/todayBlocks.jsx:29-31,56,71,228`, `tabs/todayLayout.jsx:12,16`, `moments/CelebrationPage.jsx:8-10`, `moments/StreakBrokenPage.jsx:48-50`, `friends/GroupTiles.jsx:11`, `server/src/application/habits/habitUseCases.js:64,359` · Kural: UI-17 · İlk: 2026-12-18
- Sorun: "Günün halkası" bütün alışkanlıklar bitince dolar; Seri ve Son 4 hafta kartları ise "en az bir alışkanlık" yapılan günü "halkanı doldurduğun gün" diye sayıyor; Gruplar'da üçüncü bir fiil ("kapattı"). Uygulamanın adı olan kavram belirsiz, kullanıcı seri kaygısına itiliyor.
- Düzeltme: PRODUCT.md sözlüğüne uy: "halka doldu" yalnızca hepsi bitince; seri "en az bir alışkanlık yaptığın art arda günler". Metinleri tek sabitten al.

### UX-111 · Orta · Düzeltildi (2026-12-19, #198) · `Sheet`'in varsayılan "Bitti" düğmesi kaydetmeden kapatıyor
- Yer: `ui/components.jsx:152,174` · Kural: UI-05 · İlk: 2026-12-18
- Sorun: 12 pencere varsayılan "Bitti"yi alıyor; formu olan pencerede iOS alışkanlığıyla "Bitti"ye basan kullanıcının yazdıkları gidiyor (UX-304).
- Düzeltme: `action` zorunlu olsun; formlu pencerede "Vazgeç" (değişiklik varsa sor), salt bilgi penceresinde "Kapat", "Bitti" yalnızca kaydediyorsa.

### UX-112 · Orta · Açık · Pencerenin tutma çubuğu aşağı çekince kapanmıyor
- Yer: `ui/components.jsx:171`, `ui/theme.css:291,1175,1202` · Kural: UI-05 · İlk: 2026-12-18
- Sorun: Her pencerede iOS tutma çubuğu var ama sürükleme yok; dürtme kartındaki benzer çubuk ise çalışıyor.
- Düzeltme: `Sheet`'e içerik en üstteyken aşağı sürükleyince kapanma ekle ya da çubuğu kaldır.

### UX-113 · Orta · Açık · İki ayrı alan sistemi; `.input-plain` odakta işaret göstermiyor, etiket yalnızca yer tutucuda
- Yer: `ui/theme.css:150,154,194,269,294`, `ui/AutoGrowText.jsx:5`, `ui/components.jsx:66-79`; etiketsiz alanlar `habits/HabitFormPage.jsx:326,360`, `tabs/todayParts.jsx:206`, `payments/PaymentsPage.jsx:233-241`, `workspace/Workspace.jsx:163-171` · Kural: UI-05, UI-16 · İlk: 2026-12-18
- Sorun: `Field` 20 yerde, çıplak `.input-plain` 15 dosyada 33 yerde. `.input-plain { outline: none }` global odak kuralını eziyor; klavye ya da iPad'de seçili alan görünmüyor. Yazmaya başlayınca alanların adı kayboluyor, VoiceOver "metin alanı" diyor.
- Düzeltme: `.input-plain:focus-visible` için `Field` ile aynı halka; sonra `Field`'a `as="textarea"` ve sade varyant ekleyip bütün alanları taşı.

### UX-114 · Orta · Açık · Vurgu ve ana düğme rengi ekrandan ekrana değişiyor
- Yer: `ui/theme.css:40,95,299,312,314,850,1059-1060,1077`, `auth/auth.css:22-23`, `focus/FocusPage.jsx:56,121-122`; satır içi düğme boyları `tabs/todayParts.jsx:91,147,215`, `calm/ProgramPage.jsx:83`, `habits/LibraryPage.jsx:141` · Kural: UI-01, UI-05 · İlk: 2026-12-18
- Sorun: Ana düğme içeride siyah/beyaz, odakta çivit gradyan, girişte mavi; bağlantılar içeride mor, girişte Google mavisi. `--acc` üç kez tanımlı (ikisi ölü). Düğme boyu 40-58 px arasında yedi farklı değer.
- Düzeltme: Tek `--primary-bg/fg`, tek `--acc`; `.btn-indigo`, `.play-btn` gradyanı ve `--link`'i kaldır; düğme boyu yalnızca `.btn` (54) ve `.btn.sm` (44).

### UX-115 · Orta · Açık · Sabit renkli küçük başlıklar okunmuyor
- Yer: `focus/FocusPage.jsx:121-122,140,189` ("SEANS TAMAM" #6f8cff, 2.7-3.1:1; çivit #5e8bff/#4f46e5/#5e5ce6), `reminder/Reminder.jsx:232-234` ("HATIRLATMA" #ff9f0a, 2.06:1), `ui/theme.css:299,306,312,314,655,797` (odak testi sayacı #ff9f0a açık zeminde 1.81:1; hatırlatıcı notu turuncu), `tabs/ProgressPage.jsx:78` (#20b8a0/#5ac8fa) · Kural: UI-01, UI-02 · İlk: 2026-12-18
- Düzeltme: `.eyebrow` sınıfı ve temaya göre değişen tokenlar (`--focus`, `--warn-text`, `--orange-text`), açık ve koyu değerler kontrastla seçilsin.

### UX-116 · Orta · Açık · Boşluk ölçeği hiç kullanılmıyor, yazı ölçeğinin dışına çıkılıyor
- Yer: `ui/theme.css:14,22-30`, `tabs/ProgressChart.jsx:96,153,206`, `tabs/ProgressPage.jsx:330,455,480`, `focusTest/FocusTestPage.jsx:224`, `auth/auth.css:19-20`, `auth/twoFactor.css:7` · Kural: UI-01 · İlk: 2026-12-18
- Sorun: `--sp-*` hiç kullanılmıyor; JSX'te 754 satır içi stil, 4'ün katı olmayan 50'den fazla boşluk. Grafik yazıları 10-11 px ve `--sub2`; büyük sayılar 48/64/72 px ölçek dışı.
- Düzeltme: Grafik yazılarını `--fs-12` ve `--sub`'a çıkar, `--fs-48`/`--fs-64` ekle, yeni kodda boşluk için yalnızca `--sp-*`; stylelint ile px yasağı.

### UX-117 · Orta · Açık · Kullanıcının seçtiği alışkanlık renklerinde beyaz simge ve gün numarası okunmuyor
- Yer: `habits/habitMeta.js:52-89`, `ui/theme.css:343,350,429-433,972` · Kural: UI-02 · İlk: 2026-12-18
- Sorun: Paletteki 26 rengin 22'si beyazla 3:1'in altında (#ffcc00 1.51, #64d2ff 1.72, #30d158 2.02). Takvimde yapılan günler renk zemine beyaz 14 px numarayla yazılıyor.
- Düzeltme: Zeminin parlaklığına göre ön plan rengini hesaplayan yardımcı (açık renkte koyu yazı) ya da paleti kısıtla.

### UX-118 · Orta · Açık · iOS 15'e izin veriliyor ama CSS iOS 16.2+ istiyor
- Yer: `web/ios/App/App.xcodeproj/project.pbxproj:251`, `ui/theme.css:194,876,884,966,988,1097` (17 yerde `color-mix`, `:has`) · Kural: UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Eski sürümde "kısmen yapıldı" günleri boş görünüyor, düzenleme başlığı saydam kalıyor, alan odak halkası çıkmıyor.
- Düzeltme: Hedefi 16.4'e çıkar ya da her `color-mix`'ten önce düz renkli yedek satır yaz.

### UX-119 · Orta · Açık · Üç ayrı simge kaynağı; kapat düğmeleri yazı karakteriyle
- Yer: `ui/icons.jsx:18-56,76-92`, `ui/sf.jsx:4-83`, `ui/photo.jsx:56`, `friends/PokeBanner.jsx:211`, `workspace/ActivityPage.jsx:932,983`, `ui/DateSelect.jsx:55`, `games/gameMeta.js:2-4`, `payments/paymentData.js:12-15` · Kural: UI-05 · İlk: 2026-12-18
- Sorun: `icons.jsx` ile `Sf` aynı simgeleri farklı çizgi kalınlığıyla çiziyor; ✕/× boyları 16-28 px arası; ♞ ❖ ⚡ ☁ ♪ cihaza göre farklı, Android'de emoji olabilir.
- Düzeltme: `icons.jsx`'i kaldırıp `Sf`'ye geç, `Sf`'ye `xmark` ekle, yazı karakteri simgeleri SVG yap.

### UX-120 · Orta · Açık · Segmentli seçiciler üç farklı ARIA kalıbıyla, grup adı yok, kapalı seçenek etkin görünüyor
- Yer: `focus/FocusPage.jsx:20-29,233-237`, `tabs/ProgressPage.jsx:430`, `habits/HabitFormPage.jsx:333-342`, `appearance/PaletteSheet.jsx:84-90`, `payments/PaymentsPage.jsx:251-256`, `ui/theme.css:239` · Kural: UI-05, UI-16 · İlk: 2026-12-18
- Sorun: VoiceOver "Hafta, düğme, seçili" diyor ama neyin haftası olduğunu söylemiyor; palet seçicide `role=tab` ile `aria-pressed` karışık. Odak seansında seçilemeyen süreler diğerleriyle aynı görünüyor.
- Düzeltme: `ui/`'de tek `Segmented` (`radiogroup`, görünür başlığa bağlı, `aria-checked`, `:disabled` stili ve nedeni).

### UX-121 · Orta · Açık · Sayfa değişince ekran okuyucuya bir şey söylenmiyor
- Yer: `App.jsx:104-111`, `web/index.html:7`, `habits/HabitFormPage.jsx:251` · Kural: UI-16 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Yalnızca kaydırma sıfırlanıyor; odak eski öğede kalıyor, başlık hep "Halka", bazı ekranlarda `h1` yok.
- Düzeltme: Rota değişince sayfanın `h1`'ine (`tabIndex=-1`) odak ver, `document.title`'ı "Ekran · Halka" yap.

### UX-122 · Orta · Açık · Bazı işler yalnızca jestle yapılabiliyor
- Yer: `friends/FriendsPage.jsx:155-200` (mesajlı dürtme yalnızca basılı tutunca), `ui/Tip.jsx:16`, `tabs/HabitRow.jsx:33-48`, `tabs/TodayPage.jsx:212-223` (Bugün'de alışkanlık sırası yalnızca sürükleme), `habits/HabitsPage.jsx:12-28`, `tabs/todayLayout.jsx:346-352` · Kural: UI-11, UI-16 · İlk: 2026-12-18
- Sorun: Mesajla dürtmenin varlığı hiçbir yerde yazmıyor. VoiceOver kullanıcısı sırayı değiştiremiyor, taşınan satırın yeni yeri duyurulmuyor.
- Düzeltme: Görünür "Mesajla dürt" seçeneği; satır menüsüne "Yukarı taşı / Aşağı taşı" (kutu menüsündeki gibi), taşıyınca "3. sıraya taşındı" duyur.

### UX-123 · Orta · Kısmen · Sekme çubuğunda seçili olmayanların adı yok, odak halkası görünmüyor
- Yer: `ui/glass.jsx:69-79`, `ui/theme.css:866-869,1272` · Kural: UI-16 · İlk: 2026-12-18
- Sorun: Yalnızca seçili sekmenin adı yazıyor; yeni kullanıcı simgelerin nereye gittiğini tahmin ediyor. Odak halkası sabit #b3a8ff (açıkta ~2:1, koyu temada beyaz çubukta 1.94:1).
- Yapıldı (2026-12-23): Çubuk temanın kutu renginde, odak halkası sekmenin yazı rengini alıyor. Kalan: seçili olmayan sekmelerin adı.
- Düzeltme: Bütün sekmelerde küçük etiket; odak rengi çubuğun kapsamında zıt bir tokendan.

### UX-124 · Orta · Açık · iOS uygulaması İngilizce bölgede, sistem parçaları İngilizce çıkabilir
- Yer: `web/ios/App/App/Info.plist:7-8` (`CFBundleDevelopmentRegion` = en, `CFBundleLocalizations` yok) · Kural: UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: Bölgeyi `tr` yap, `CFBundleLocalizations`'a `tr` ekle, `tr.lproj` oluştur.

### UX-125 · Orta · Açık · Hatalar altı farklı biçimde gösteriliyor
- Yer: `ui/components.jsx:223-228` (`Alert`), `reminder/Reminder.jsx:35-40` ve `payments/PaymentsPage.jsx:17-22` (iki yerel `ErrorText`), `friends/PokeBanner.jsx:214` ve `quit/QuitBlock.jsx:173` (rolsüz), `tabs/HabitRow.jsx:208`, `habits/HabitDetailPage.jsx:175` · Kural: UI-05 · İlk: 2026-12-18
- Sorun: Aynı tür mesaj ekrandan ekrana farklı boy, renk ve rolde; bazıları ekran okuyucuya hiç duyurulmuyor.
- Düzeltme: Tek `Alert`/`ErrorText` (`role="alert"`, `--red-text`), yerel kopyaları sil.

### UX-126 · Düşük · Açık · Aynı işi yapan yerel bileşen kopyaları
- Yer: `friends/AddGroupSheet.jsx:150` ve `profile/ProfilePage.jsx:124` (iki `NameSheet`), `focus/FocusPage.jsx:20` (`Segmented`), `workspace/ReportFilter.jsx:75` (`Pill`), `classes/ClassPage.jsx:318` (`Confirm`), `classes/ClassPage.jsx:276-284` ve `friends/FriendsPage.jsx:31-41` (iki farklı kopyala davranışı) · Kural: UI-05 · İlk: 2026-12-18
- Düzeltme: `Segmented`, `ConfirmSheet`, `NameSheet`, `CopyButton`'ı `ui/`'ye taşı, kopyaları sil.

### UX-127 · Düşük · Açık · Büyük/küçük harf ve düğme yazımı tutarsız
- Yer: "Tekrar dene" `FocusPage.jsx:96`, `Reminder.jsx:66`, `ProfilePage.jsx:330`, `GroupProgress.jsx:114`, `ProgressPage.jsx:448`, `PaymentsPage.jsx:105` / "Tekrar Dene" `FocusPage.jsx:207`, `TodayPage.jsx:268`, `FocusTestPage.jsx:350`; "Grup ekle" `GroupsPage.jsx:53` / "Grup Ekle" `AddGroupSheet.jsx:78`; başlıklar `todayParts.jsx:126,204`, `RedeemSheet.jsx:29`, `WordStart.jsx:33`; kaynakta büyük harf `HabitFormPage.jsx:291,313,345`, `ProfilePage.jsx:194-244`; `ActivityPage.jsx:745` "Yapılacağı düzenle" (doğrusu "Yapılacak işi düzenle") · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Başlık ve düğmelerde cümle düzeni, büyük harf CSS'ten; aynı eylem için aynı metin.

### UX-128 · Düşük · Açık · Ölü ve üst üste yazılmış stiller
- Yer: `ui/theme.css:181`/`:1071` (`.card` köşesi 12 → 26), `:173-174`/`:1061-1062` (`.h1`/`.h2` iki kez), `:40`/`:1059` (`--acc`), `:220-225,263-285,515-529,544` (kullanılmayan sınıflar) · Kural: UI-01 · İlk: 2026-12-18
- Sorun: 40'tan fazla sınıf kullanılmıyor, yeni kod ezilen değeri örnek alıyor; köşe yarıçapı için 27 farklı değer.
- Düzeltme: Ölüleri sil, ezilenleri birleştir; `--r-sm/md/lg/pill` ve `--shadow-1/2` tokenları ekle.

### UX-129 · Düşük · Açık · z-index ölçeksiz; hatırlatma ile odak testi aynı katmanda
- Yer: `ui/theme.css:288,317,532,651,758,808,1170`, `App.jsx:87` · Kural: UI-20 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: 4'ten 1000'e elle yazılmış değerler; hatırlatma (50) ve tam ekran odak testi (50) aynı katmanda; dürtme kartı (45) açık pencerelerin ve fotoğraf kırpmanın üstüne çıkıyor.
- Düzeltme: `--z-*` ölçeği; tam ekran işlerde global açılır pencereleri beklet (bkz. UX-510).

### UX-130 · Düşük · Açık · Basma efekti tam ekran arka plana da uygulanıyor
- Yer: `ui/theme.css:152-153,289,759` · Kural: UI-05 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Global `button:active { transform: scale(.96) }` pencere arkasındaki karartmaya da uygulanıyor; kenarlarda karartılmamış sayfa görünüyor.
- Düzeltme: Efekti yalnızca düğme sınıflarına uygula, `.sheet-scrim` ve `.photo-scrim` hariç.

### UX-131 · Düşük · Açık · iPhone yatayda çentik payı yok
- Yer: `web/ios/App/App/Info.plist` (UISupportedInterfaceOrientations), `ui/theme.css:651,758` · Kural: UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: iPhone'da yalnızca dikey kullanım ya da tam ekran katmanlara `safe-area-inset-left/right`.

### UX-132 · Düşük · Açık · Aynı şey için farklı kelimeler, uygulamanın sesi bazen "ben" bazen "biz"
- Yer: `tabs/todayLayout.jsx:22` ("Hatırlat"), `reminder/Reminder.jsx:107,114,120,130,161,234,246` ("Hatırlatıcı", "HATIRLATMA", "not", "hatırlatacağım"), `auth/TwoFactorStep.jsx:108` ("gönderdik"), `payments/PaymentsPage.jsx:251` ("haber verelim"), `profile/notifTypes.js:14,16` ("Sınıf ve ekipler", "Yönetici… ödevi"), `legal/legalTexts.js:26` ("yanındayım" ↔ arayüzde "Destek ol") · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: PRODUCT.md sözlüğü: nesne "hatırlatıcı", vakti gelen "hatırlatma"; ses her yerde "biz"; grup türüne göre değişen kelimeler `wordsFor()`'dan.

### UX-133 · Düşük · Açık · Küçük yazım tutarsızlıkları
- Yer: yol oku `HabitDetailPage.jsx:62` (›), `PaymentsPage.jsx:255` ve `Reminder.jsx:161` (→), `ClassPage.jsx:289` ve `core/push.js:12` (>); düz kesme işareti `TwoFactorSheet.jsx:68`, `ProgressPage.jsx:294,420`, `QuitBlock.jsx:166`; "mail" `TwoFactorSheet.jsx:150` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Yolda `›`, kesme işaretinde `’`, "e-posta".

### UX-134 · Orta · Açık · 44 px'ten küçük dokunma alanları (ilk listede olmayanlar)
- Yer: `ui/theme.css:189` `.icon-btn` 40 (şifre göster), `auth/twoFactor.css:36` `.tf-link` 40, `auth/auth.css:48,55` (Kayıt/Giriş geçişi ~32, yasal bağlantılar ~28), `ui/theme.css:239` `.segmented button` 36 (`:224` profil menüsünde 32), `:251` `.switch` 52×32 ve satır dokunulamıyor (`ProfilePage.jsx:313,350-371`, `NotificationsPage.jsx:32-37`, `ClassPage.jsx:112-125`), `:357` `.chip` 36, `:411` `.day-pick` 40, `:702` `.topic-chip` 36, `:788` `.photo-remove` 34, `:753` `.done-more` ~24, `:313` `.text-btn` 40, `:462` grafik türü seçici 28, `:798` hatırlatma düğmesi 42, `:997` `.habits-link` 36, `classes/LockedBanner.jsx:11` (`minHeight: 32` ezmesi), Profil "X gün alışkanlık yaptın" bağlantısı 36 · Kural: UI-04 · İlk: 2026-12-18
- Düzeltme: Görünüşü koruyup `::after` ile alanı büyüten ortak bir yardımcı (`.hit44`); anahtarlı satırın tamamı `<label>`.

### UX-135 · Orta · Açık · Yazılan içerik pencere ya da sayfa kapanınca sorulmadan siliniyor
- Yer: `ui/components.jsx:158-167`, `workspace/ActivityPage.jsx:902` (paylaşım/teslim: not, fotoğraf, 3 dosya), `workspace/Workspace.jsx:157` (yeni proje tanımı), `habits/HabitFormPage.jsx:247-255`, `habits/LibraryPage.jsx:51-59` · Kural: UI-08 · İlk: 2026-12-18
- Sorun: Karartmaya ya da "Vazgeç"e yanlışlıkla dokunmak her şeyi uyarısız siliyor.
- Düzeltme: Değişmiş form varken kapatmada "Yazdıkların silinsin mi?" sor ya da taslağı bellekte tutup geri getir.

---

## 2. Giriş ve ilk açılış

### UX-201 · Yüksek · Düzeltildi (2026-12-19, #201) · Bağlantı yokken açılış, oturumu açık kullanıcıyı giriş ekranına atıyor
- Yer: `core/AuthContext.jsx:13-20`, `App.jsx:80-93`, `core/api.js:42-46`, `ui/components.jsx:123-141` · Kural: UI-21 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: `me()` ağ hatası ya da 5xx dönünce kullanıcı "Tekrar hoş geldin." formunu görüyor; "Bağlantı gelince kaldığın yerden devam edebilirsin" yazıyor ama bağlantı gelince bir şey yeniden denenmiyor.
- Düzeltme: Token varken ağ/5xx hatasında `user`'ı boşaltma, "Bağlanılamadı · Tekrar dene" göster, `online` olayında yeniden dene; girişe yalnızca 401'de git.

### UX-202 · Yüksek · Düzeltildi (2026-12-19, #201) · Oturum isteği takılırsa logo sonsuza kadar dönüyor
- Yer: `ui/Intro.jsx:58-78`, `App.jsx:140,156-158`, `core/api.js:42-46` · Kural: UI-21 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: İsteklere zaman aşımı (AbortController, ~10 sn); 5-6 sn sonra "Bağlantı yavaş · Tekrar dene".

### UX-203 · Yüksek · Düzeltildi (2026-12-19, #202) · Kayıtta KVKK/Gizlilik bağlantısı formu siliyor, geri "Giriş"e götürüyor
- Yer: `auth/RegisterForm.jsx:48-57`, `legal/LegalPage.jsx:15`, `ui/components.jsx:46-51`, `App.jsx:167-176` · Kural: UI-08, UI-10 · İlk: 2026-12-18
- Düzeltme: Hukuki metni kayıt ekranının üstünde bir pencerede aç ya da taslağı sakla; oturumsuzken `BackLink` geçmişe dönsün.

### UX-204 · Yüksek · Kısmen · Kayıtta e-posta yazım hatası görülemiyor, düzeltmek her alanı sildiriyor
- Yer: `auth/TwoFactorStep.jsx:108,168-169`, `auth/AuthPage.jsx:75-83`, `server/src/application/auth/twoFactor.js:12-19,70` · Kural: UI-08, UI-12 · İlk: 2026-12-18
- Sorun: Kod ekranı adresi maskeli gösteriyor ("b***@g***.com"), "gmial.com" fark edilmiyor ve kod hiç gelmiyor. "Bilgileri düzelt" ad, e-posta ve iki şifreyi siliyor. Girişte bilet süresi dolunca tek çıkış yanlış adlı "Başka bir hesapla giriş yap".
- Düzeltme: Kayıtta kullanıcının yazdığı adresi istemcide açık göster; form durumunu `AuthPage`'e taşı; geri bağlantısı "Bilgileri düzelt" olsun ve e-postayı korusun.
- 2026-12-21 (#222): kayıtta yazılan e-posta kod ekranında açık; "Bilgileri düzelt" formu dolu bırakıyor. Kalan: girişte bilet süresi dolunca tek çıkışın adı.

### UX-205 · Orta · Açık · Giriş ve ilk kurulum akışı çok uzun, "Atla" başka bir işe götürüyor
- Yer: `auth/AuthPage.jsx:47`, `auth/Welcome.jsx:21-45`, `onboarding/OnboardingPage.jsx:74-86,117-126,153-155`, `server/src/application/auth/login.js:15` · Kural: UI-12 · İlk: 2026-12-18
- Sorun: Her girişte e-posta kodu, ardından bir "Halkan seni bekliyor · Başla" ekranı. Yeni kullanıcı en az 9 ekrandan geçiyor, iki kez "hoş geldin" görüyor; hedef adımında "Atla" odak testine götürüyor.
- Düzeltme: Welcome yalnızca kayıtta; onboarding'deki hoş geldin slaytını onunla birleştir; "Atla" Bugün'e gitsin, odak testi Bugün'de öneri kartı olsun.

### UX-206 · Orta · Açık · Yeni kullanıcı Bugün'ü bir an görüp onboarding'e sıçrıyor
- Yer: `tabs/TodayPage.jsx:115-117`, `auth/Welcome.jsx:5-14`, `App.jsx:96-101` · Kural: UI-10 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: Yönlendirmeyi Bugün çizilmeden önce yap ya da `onboarded` gelene kadar iskelet göster.

### UX-207 · Orta · Açık · Kayıt düğmesi nedenini söylemeden kapalı, sistemin İngilizce balonu çıkabiliyor
- Yer: `auth/RegisterForm.jsx:20,23-38` · Kural: UI-12 · İlk: 2026-12-18
- Düzeltme: Giriş formundaki yöntem: düğme hep etkin, `noValidate`, eksik alanın altında Türkçe hata, ilk hatalı alana odak.

### UX-208 · Orta · Açık · Kod 6 hane olunca kendiliğinden doğrulanmıyor
- Yer: `auth/TwoFactorStep.jsx:81,114-117,132-141` · Kural: UI-12 · İlk: 2026-12-18
- Sorun: Sayı klavyesinde Return yok; her girişte klavyeyi kapatıp "Doğrula"yı bulmak gerekiyor.
- Düzeltme: `code.length === 6` olunca `submit()`; düğme yedek kalsın.

### UX-209 · Orta · Açık · Süresi dolmuş şifre yenileme bağlantısında çıkış yolu yok
- Yer: `auth/ResetPasswordPage.jsx:29,31-47` · Kural: UI-06 · İlk: 2026-12-18
- Düzeltme: Bu hatada ve token yokken formu gizle, "Yeni bağlantı iste" birincil düğmesi.

### UX-210 · Orta · Açık · Oturum düşünce kullanıcı açıklamasız girişe atılıyor
- Yer: `core/AuthContext.jsx:29-33`, `core/api.js:49-52`, `App.jsx:92-93` · Kural: UI-21 · İlk: 2026-12-18
- Düzeltme: `SESSION_EXPIRED`'da bayrak tut, giriş ekranında "Oturumunun süresi doldu, tekrar giriş yap."

### UX-211 · Orta · Açık · Günün sözü VoiceOver'a okunmuyor
- Yer: `ui/QuoteSplash.jsx:25-32` · Kural: UI-16 · İlk: 2026-12-18
- Sorun: Bütün ekran `aria-label="Devam et"` olan tek düğme; etiket sözü eziyor. "Devam etmek için dokun" oturum hazır değilken de görünüyor.
- Düzeltme: `aria-label`'ı kaldır, sözü düğmenin dışına al; ipucunu `ready` olunca göster.

### UX-212 · Orta · Açık · Açılış sözlerinde suçlayıcı ton, onboarding'de seri baskısı
- Yer: `ui/quotes.js:3,12,13,15,17,19,20`, `onboarding/OnboardingPage.jsx:76-85` · Kural: UI-18 · İlk: 2026-12-18
- Sorun: "Yarın yaparım diyenlerin yarınları hiç gelmez.", "Düşmek başarısızlık değildir; düştüğün yerde kalmak başarısızlıktır." gibi sözler; bazı yazar atıfları doğrulanmamış (Henry Ford, Theodore Roosevelt, Seneca). İkinci onboarding mesajı "Aksatmadıkça serin uzar."
- Düzeltme: Şefkatli sözlerle değiştir, doğrulanamayan atıfları yazarsız yaz; seriyi esnek anlat ("Kolay halini yapmak da sayılır").

### UX-213 · Orta · Açık · Zorunlu bekleme süreleri birikiyor, hikaye geçilemiyor
- Yer: `ui/Intro.jsx:10-13`, `ui/IntroStory.jsx:10-12,44-51`, `auth/TwoFactorStep.jsx:10-12,85`, `auth/useSubmit.js:3-5`, `ui/QuoteSplash.jsx:6`, `App.jsx:130-146` · Kural: UI-16 · İlk: 2026-12-18
- Sorun: Her soğuk açılış en az 2.1 sn logo; oturumsuz her açılış 4.15 sn hikaye (görünür "Geç" yok, VoiceOver ile geçilemiyor); kod doğrulama en az 2.2 sn ve hareket azaltmada kısalmıyor; söz ekranı 3.5 sn ve anlamsız anlarda çıkıyor.
- Düzeltme: Logo `ready` olunca kısalsın; hikaye yalnızca ilk kurulumda ve "Geç" ile; beklemeler hareket azaltmaya uysun.

### UX-214 · Orta · Açık · Kod ve onboarding adımları geçmişe yazılmıyor, geri hareketi akışı kapatıyor
- Yer: `auth/AuthPage.jsx:34-36,76`, `onboarding/OnboardingPage.jsx:98,140-142,231-235` · Kural: UI-10 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: Adımı URL'ye yaz (`?adim=kod`) ya da Capacitor `backButton`'da adım geri al.

### UX-215 · Orta · Açık · Rehber eksik, sade Bugün'de diğer modüllere yol yok
- Yer: `onboarding/GuidePage.jsx:6-12`, `onboarding/OnboardingPage.jsx:123-124`, `tabs/todayLayout.jsx:26` · Kural: UI-13 · İlk: 2026-12-18
- Sorun: İlk kurulum Bugün'ü yalnızca halka ve alışkanlıklarla başlatıyor; Rehber 5 konu, odak seansı, kütüphane, program, bahçe, sınıflar yok; Gruplar kapalıyken de "Git" duruyor.
- Düzeltme: Rehber bütün modülleri kapsasın, kapalıları "Aç" ile göstersin; Bugün'de bir kez "Daha fazla kutu ekleyebilirsin" ipucu.

### UX-216 · Orta · Açık · Kullanım Koşulları yok, veri sorumlusu belirsiz
- Yer: `legal/LegalPage.jsx:6`, `legal/legalTexts.js:5-6,14-17`, `profile/ProfilePage.jsx:389-400` · Kural: UI-22 · İlk: 2026-12-18
- Sorun: KVKK metni veri sorumlusunu "Halka ekibi" diye tanımlıyor; iletişim başka alan adında (info@aegis.net.tr). Profil'de destek/iletişim satırı yok. Mağazaya göndermeden önce gerekli. Hukuki yeterlilik uzman görüşü ister.
- Düzeltme: Kullanım Koşulları sayfası ve kayıt bağlantısı; veri sorumlusu adı ve iletişim; Profil'e "Destek ve geri bildirim".

### UX-217 · Düşük · Açık · Giriş formunda e-postada Return'e basmak hata ve sarsıntı gösteriyor
- Yer: `auth/LoginForm.jsx:27-38,42-62`, `auth/auth.css:99` · Kural: UI-12 · İlk: 2026-12-18
- Düzeltme: E-postaya `enterKeyHint="next"` (şifre boşsa yalnızca odak taşı), şifreye `enterKeyHint="go"`.

### UX-218 · Düşük · Açık · Giriş ekranları kendi renk ve px değerlerini kullanıyor
- Yer: `auth/auth.css:19-23,44,81`, `auth/twoFactor.css:2-4,7,21,36`, `onboarding/OnboardingPage.jsx:11-29,37`, `ui/theme.css:532` · Kural: UI-01 · İlk: 2026-12-18
- Düzeltme: Auth paletini (`--panel`, `--hair`, `--muted`, `--link`, #22b357, #e0394a) tema tokenlarına taşı.

### UX-219 · Düşük · Açık · Onboarding ve Rehber'de ekran okuyucu etiketleri eksik
- Yer: `onboarding/OnboardingPage.jsx:148-152,180`, `onboarding/GuidePage.jsx:32-34` · Kural: UI-16 · İlk: 2026-12-18
- Sorun: Adım göstergesi rolsüz `div` üstünde `aria-label`; iki hedef seçilince diğerleri nedensiz `disabled`; beş bağlantının hepsi "Git".
- Düzeltme: `role="progressbar"`; üçüncü karta `aria-disabled` ve "En fazla iki hedef"; "Git"e ekran adlı etiket.

### UX-220 · Düşük · Açık · Kod ekranında çelişen mesajlar, düğme durumu okunmuyor
- Yer: `auth/TwoFactorStep.jsx:52-57,103-108,147,149-151`, `auth/twoFactor.css:35` · Kural: UI-07, UI-16 · İlk: 2026-12-18
- Sorun: İkinci gönderim hata verince üstte "yeni kod gönderdik", altta "gönderemiyoruz". Düğme ✕ ve ✓ durumunda da "Kontrol ediliyor" okunuyor; hareket azaltmada dönmeyen halkanın yanında yazı yok.
- Düzeltme: Yeni denemede eski notu temizle; duruma göre `aria-label`; spinner yerine yazı.

### UX-221 · Düşük · Açık · Görünür şifrede otomatik düzeltme ve büyük harf açık
- Yer: `ui/components.jsx:81-101` · Kural: UI-12 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: `PasswordField`'a `autoCapitalize="none" autoCorrect="off" spellCheck={false}`.

### UX-222 · Düşük · Açık · Hata ekranı çevrimdışı hatayı "yeni sürüm" sanıyor
- Yer: `core/chunkReload.jsx:9-10,21-25,43-53` · Kural: UI-21 · İlk: 2026-12-18
- Sorun: Web'de bağlantı yokken parça inmeyince sayfa yenileniyor ve tarayıcının hata sayfası açılıyor; tek çıkış "Yenile".
- Düzeltme: `navigator.onLine` false ise yenileme, "Bağlantı yok" göster; "Bugün'e dön" ikinci düğmesi.

### UX-223 · Düşük · Açık · Onboarding ve giriş düğme adları tutarsız, ölü yol
- Yer: `onboarding/OnboardingPage.jsx:118,153-155,229`, `auth/LoginForm.jsx:76-84`, `auth/RegisterForm.jsx:38-46`, `auth/ForgotPasswordPage.jsx:39,95-97` · Kural: UI-17 · İlk: 2026-12-18
- Sorun: Aynı iş "Tanıtımı geç / Atla / Kapat / Sonra yap"; aynı ekranda "Giriş Yap" ve "Giriş yap"; şifremi unuttumda iki geri bağlantısı; `?bolum=tanitim` hiçbir yerden açılmıyor.
- Düzeltme: Sözlükte tek eylem kelimesi, yinelenen bağlantı ve ölü yol kaldırılsın.

---

## 3. Bugün

### UX-301 · Kritik · Düzeltildi (2026-12-19, #200) · Hatırlatma penceresi bağlantı yokken kapatılamıyor, uygulama kilitleniyor
- Yer: `reminder/Reminder.jsx:214-258` (düğmeler 241, 249, 252), `App.jsx:87` · Kural: UI-20 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Vakti gelen hatırlatma ekranın tamamını kaplıyor; "Kapat", "1 saat sonra" ve "Yarın bu saatte" sunucuya ulaşamayınca yalnızca hata gösteriyor, arka plan ve Escape çalışmıyor.
- Düzeltme: "Kapat" pencereyi hemen yerelde kapatsın, kayıt arkada ve sonraki açılışta denensin.

### UX-302 · Yüksek · Düzeltildi (2026-12-19, #199) · Hızlı dokununca yanlış alışkanlık işaretleniyor
- Yer: `tabs/TodayPage.jsx:286`, `tabs/HabitRow.jsx:111-116,170`; korumalı karşılığı `tabs/todayBlocks.jsx:112-117` · Kural: UI-11 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Biten satır hemen listenin sonuna iniyor; çift dokunuşta ya da sayılı alışkanlıkta ikinci dokunuş yukarı kayan başka bir alışkanlığı işaretliyor. "Sıradaki" kutusunda 600 ms koruma var, satırlarda yok.
- Düzeltme: Satırda `NEXT_GUARD_MS` benzeri koruma ya da yer değiştirmeyi ~1 sn geciktir.

### UX-303 · Yüksek · Kısmen · Bir kutuyu kaldırmak özelliği erişilmez yapıyor, bildirimler sürüyor
- Yer: `tabs/TodayPage.jsx:340-344,464`, `tabs/todayLayout.jsx:18,26,381-388`, `payments/PaymentBlock.jsx:14`, `reminder/Reminder.jsx:43`, `quit/QuitBlock.jsx:44`, `App.jsx:205`, `profile/ProfilePage.jsx:374-380` · Kural: UI-13 · İlk: 2026-12-18
- Sorun: "Alışkanlıklar" kutusu tek dokunuşla kaldırılabiliyor ve işaretlemenin tek yeri kayboluyor. Düzenli ödemeler, hatırlatıcılar ve sigarasız sayaca yalnızca kutularından ulaşılıyor; Düzenli ödemeler varsayılan düzende de yok, yani çoğu kullanıcı varlığını bilmiyor. Kutu kaldırılınca bildirimler gelmeye devam ediyor ama kullanıcı onları bulup düzenleyemiyor.
- Düzeltme: "Alışkanlıklar" kutusu kaldırılamasın; ödemeler, hatırlatıcılar ve sayaç için Profil › Uygulama'da kalıcı giriş; kaldırırken "Verilerin silinmez, Profil'den ulaşırsın".
- 2026-12-21 (#237): Alışkanlıklar kutusu kaldırılamıyor (taşınabiliyor); kutu kaldırılınca mesaj geri dönüş yolunu söylüyor (Ekranı Düzenle › Kutu Ekle); Uygulama tanıtımında “Bugün’ü düzenle” maddesi; düzenlemede kısa dokunuş menü açmıyor (menü klavye ve ekran okuyucu için). Bilerek yapılmayan: Profil’de ayrı giriş. Her kutu zaten Kutu Ekle listesinde; aynı listeyi ikinci yerde tekrarlamak yerine yol söyleniyor. Kalan: Düzenli ödemeler varsayılan düzende yok (keşfedilmiyor).

### UX-304 · Yüksek · Düzeltildi (2026-12-19, #198) · "Günü değerlendir"de "Bitti" kaydetmeden kapatıyor, boş kayıt kutlama açıyor
- Yer: `tabs/todayParts.jsx:119,126,147`, `ui/components.jsx:152,174`, `tabs/TodayPage.jsx:676-682` · Kural: UI-05, UI-08 · İlk: 2026-12-18
- Sorun: Ruh halini ve yarınki niyetini seçen kullanıcı sağ üstteki "Bitti"ye basınca hepsi gidiyor. Hiçbir şey seçmeden "Kaydet" tam ekran "Bugünü değerlendirdin" kutlaması açıyor.
- Düzeltme: Sağ üst "Vazgeç" (değişiklik varsa sor); "Kaydet" boşken kapalı; boş kayıt kutlama açmasın.

### UX-305 · Yüksek · Düzeltildi (2026-12-21, #239) · Sigarasız sayaç yalnızca cihazda; yeniden kurulumda ya da cihaz değişince kayboluyor
- Yer: `quit/QuitBlock.jsx:9-10,55-59,179-181` · Kural: UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Bırakma tarihi, fiyat ve sayı yalnızca localStorage'da; iOS depolama azalınca bunu silebilir; web ve telefonda iki ayrı sayaç. Kurulumda bunun söylenmediği yer yok.
- Düzeltme: Hesaba kaydet; cihazda kalacaksa Capacitor Preferences ve kurulumda "Bu sayaç yalnızca bu cihazda saklanır".

### UX-306 · Orta · Açık · "Seri bitti" açılışta araya giriyor, kullanıcıyı başka sayfadan çekebiliyor
- Yer: `tabs/TodayPage.jsx:120-131`, `moments/StreakBrokenPage.jsx:20-28,39,48,63` · Kural: UI-10, UI-18 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Kontrol eşzamansız; cevap gelince `navigate('/seri', { replace: true })` kullanıcıyı geçtiği sayfadan çekiyor. Ekranın en büyük yazısı "Dün hiçbir alışkanlığını işaretlemedin.", ardından "NEDEN YAPAMADIN?".
- Düzeltme: Bugün'ün üstünde kapatılabilir sakin bir kart; başlık "Dün ara verdin, sorun değil.", soru "Dün nasıldı? (isteğe bağlı)".

### UX-307 · Orta · Açık · 7/30/100 gün kutlaması yalnızca akşam değerlendirmesine bağlı
- Yer: `moments/CelebrationPage.jsx:13-17`, `tabs/TodayPage.jsx:681`, `tabs/todayLayout.jsx:21` · Kural: UI-13 · İlk: 2026-12-18
- Sorun: O akşam "Günü değerlendir"i açmayan kişi 7, 30 ya da 100. gününü hiç kutlamıyor; değerlendirme günün başında yapılırsa kilometre taşı atlanabiliyor.
- Düzeltme: Kilometre taşını seriyi o gün sayıya ulaştıran işaretlemeye bağla, "görüldü"yü sunucuda tut.

### UX-308 · Orta · Açık · Yüklenirken ya da hatada "0 / 28 gün"; Ödemeler kutusu sonsuza dek "Yükleniyor…"
- Yer: `tabs/todayBlocks.jsx:65-70,78-80,223-230`, `payments/PaymentBlock.jsx:10,21` · Kural: UI-06 · İlk: 2026-12-18
- Düzeltme: Yüklenirken iskelet, hatada "Alınamadı · Tekrar dene"; bilinmeyen veriyi 0 çizme.

### UX-309 · Orta · Açık · Geçmiş gün açıkken metinler hâlâ "bugün" diyor; alışkanlığı olmayana "Halkanı doldurdun"
- Yer: `tabs/TodayPage.jsx:192,331,594-601`, `tabs/todayParts.jsx:43`, `tabs/todayBlocks.jsx:118-125` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Bant günü adıyla söylesin ("16 Aralık Çarşamba'yı düzenliyorsun"), metinler `isToday`'e göre; sıfır alışkanlık ayrı durum.

### UX-310 · Orta · Açık · Gün şeridi: üç gün kullanılamıyor, en soldaki başka şey açıyor, 2 günden eskisi görülemiyor
- Yer: `tabs/TodayHead.jsx:41-63`, `tabs/TodayPage.jsx:65`, `tabs/todayParts.jsx:174` · Kural: UI-10 · İlk: 2026-12-18
- Sorun: Yedi günün üçü gelecekte ve soluk; en soldaki gün "Bu hafta" penceresini açıyor; eski günler salt okunur bile açılmıyor; her dokunuş geçmişe kayıt ekliyor.
- Düzeltme: Şerit yalnızca geçmiş günler, bugün sağda; eski günler salt okunur; `replace: true`.

### UX-311 · Orta · Düzeltildi (2026-12-21, #240) · Sigarasız sayaçta tarih alanı cihaz diline göre, fiyat ayrıştırması farklı
- Yer: `quit/QuitBlock.jsx:105,163`, karşılaştırma `reminder/Reminder.jsx:156-159` · Kural: UI-05 · İlk: 2026-12-18
- Sorun: Ham `datetime-local` İngilizce cihazda "12/18/2026, 3:45 PM" gösteriyor; "1.250,50" yazınca hata.
- Düzeltme: `DateSelect` + `TimeSelect` ve `parseNumber`.

### UX-312 · Orta · Açık · Sigaraya dönen kişi için tek yol "Sayacı sıfırla" (her şeyi siler)
- Yer: `quit/QuitBlock.jsx:177-186` · Kural: UI-09, UI-18 · İlk: 2026-12-18
- Düzeltme: "Yeniden başladım": bırakma zamanı şimdi, önceki denemenin süresi ve birikimi korunsun; silme ayrı ve ikincil.

### UX-313 · Orta · Açık · Düzen değişiklikleri kaydedilemezse sessizce geri dönüyor
- Yer: `tabs/TodayPage.jsx:332,337`, `core/PrefsContext.jsx:29-35` · Kural: UI-07 · İlk: 2026-12-18
- Düzeltme: `updatePrefs` hata bildirsin, "Düzen kaydedilemedi · Tekrar dene".

### UX-314 · Orta · Açık · "Sıradaki" kutusu küçük boyda adı neredeyse tamamen kesiyor
- Yer: `tabs/todayBlocks.jsx:131-137`, `ui/theme.css:969-970` · Kural: UI-01 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: `.blk-next.compact .next-title` için 20 px ve iki satır kırpma.

### UX-315 · Düşük · Açık · Arkadaşlar kapalıyken bildirim zili boşuna duruyor
- Yer: `tabs/TodayPage.jsx:572-575`, `tabs/NewsSheet.jsx:106-108` · Kural: UI-13 · İlk: 2026-12-18
- Düzeltme: `friendsOn` false ise zili gizle.

### UX-316 · Düşük · Açık · Pazar odak testi kartı kapatılamıyor
- Yer: `tabs/TodayPage.jsx:603-604`, `server/src/application/focusTest/focusTestUseCases.js:17` · Kural: UI-13 · İlk: 2026-12-18
- Düzeltme: Bir modüle bağla ya da "Bu hafta gösterme".

### UX-317 · Düşük · Açık · "Tümü" bağlantısı küçük ve ne açtığı belirsiz
- Yer: `tabs/TodayPage.jsx:464-466`, `ui/theme.css:997` · Kural: UI-04, UI-17 · İlk: 2026-12-18
- Düzeltme: Metin "Yönet", `min-height: 44px`.

---

## 4. Alışkanlıklar

### UX-401 · Yüksek · Düzeltildi (2026-12-20, #203) · "En fazla … kez" hedefi 5'in altına inmiyor, yazılan 1-4 sessizce 5 oluyor
- Yer: `habits/HabitFormPage.jsx:13,122-125,351-357`, `habits/habitMeta.js:205,223` · Kural: UI-12 · İlk: 2026-12-18
- Sorun: "Şeker en fazla 1 kez" düzenlenirken − soluk, kutuya 1 yazınca 5 oluyor; kaydedilince sınır sessizce gevşiyor.
- Düzeltme: Adımlayıcının min değeri ölçümden gelsin ("kez" ya da `max` için 1); sınıra çekilen değer alanın altında söylensin.

### UX-402 · Yüksek · Düzeltildi (2026-12-21, #229) · Kütüphane eklenmiş alışkanlıkları ve kalan yeri göstermiyor, tek çakışma bütün seçimi düşürüyor
- Yer: `habits/LibraryPage.jsx:20-34,97-119`, `server/src/application/habits/habitUseCases.js:89-107,276-289` · Kural: UI-12 · İlk: 2026-12-18
- Düzeltme: Aktif listeyi de çek; var olanlar "Eklendi" ve kapalı; alt çubukta "2 yerin var"; sınır dolunca + kapalı.

### UX-403 · Yüksek · Düzeltildi (2026-12-21, #219) · Takvimde gün durumu yalnızca renkle; ekran okuyucu yalnızca rakam okuyor
- Yer: `habits/HabitDetailPage.jsx:142-146`, `ui/theme.css:429-433`, `habits/habitMeta.js:73,78,84` · Kural: UI-03, UI-16 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Yapıldı/kolay hali/yapılmadı `title` içinde, dokunmatikte duyulmuyor; "kolay hali" ile "yapılmadı" arasındaki tek fark çerçeve rengi. Renk kontrastı UX-117.
- Düzeltme: Her güne `aria-label` ("3 Aralık, yapıldı"), kolay haline şekil işareti.

### UX-404 · Orta · Açık · Arşivden geri getirmede sınır mesajı yanlış; 100'lük toplam sınır görünmüyor
- Yer: `habits/ArchivePage.jsx:32-50`, `server/src/application/habits/habitUseCases.js:100-106,113-120,306-312`, `habits/HabitsPage.jsx:210-214` · Kural: UI-12, UI-17 · İlk: 2026-12-18
- Düzeltme: Arşivde "x / 10 aktif", sınır doluyken "Geri getir" kapalı ve nedeni yazılı; sunucu geri getirme için kendi mesajını dönsün.

### UX-405 · Orta · Açık · Detaydan arşivlemede bildirim 1.2 sn'de yarıda kalıyor, geri alma yok, zamanlayıcı temizlenmiyor
- Yer: `habits/HabitDetailPage.jsx:58-79,172-174` · Kural: UI-07, UI-10 · İlk: 2026-12-18
- Düzeltme: Hemen geldiği sayfaya dön ve bildirimi ("Geri al" ile) orada göster; zamanlayıcıyı temizle; silmeden sonra "Silindi".

### UX-406 · Orta · Düzeltildi (2026-12-22, #244) · "Saat" anahtarı hatırlatma gibi görünüyor ama bildirim kurmuyor
- Yer: `habits/HabitFormPage.jsx:200,444-455` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Ya gerçekten bildirim kursun ya da adı "Planlanan saat" olsun ve hatırlatıcı kurmak ayrı bir bağlantı olsun; varsayılan saat seçilen bağa göre.

### UX-407 · Orta · Düzeltildi (2026-12-22, #245) · Seçili ölçüm ya da sıklık çipine tekrar dokunmak hedefi sıfırlıyor
- Yer: `habits/HabitFormPage.jsx:158-166,196-198` · Kural: UI-08 · İlk: 2026-12-18
- Düzeltme: Değer değişmiyorsa hiçbir şey yapma; ölçüm başına eski hedefi sakla.

### UX-408 · Orta · Düzeltildi (2026-12-22, #245) · Sıklık sayısına ondalık yazılabiliyor, sunucu reddedince hata görünmüyor
- Yer: `habits/HabitFormPage.jsx:122-125,137-146,409-416`, `server/src/domain/Habit.js:53-57` · Kural: UI-12 · İlk: 2026-12-18
- Düzeltme: Adımlayıcıya `integer` seçeneği, `inputMode="numeric"`, tam sayıya yuvarla.

### UX-409 · Orta · Düzeltildi (2026-12-22, #245) · Düzenleme formu yüklenirken boş varsayılanları gösteriyor, yazılanlar ezilir
- Yer: `habits/HabitFormPage.jsx:173,180-188` · Kural: UI-06 · İlk: 2026-12-18
- Düzeltme: Veri gelene kadar iskelet ve kapalı alanlar; hatada formu gizle, "Tekrar dene".

### UX-410 · Orta · Düzeltildi (2026-12-22, #245) · "Daha fazla seçenek" asıl seçimleri saklıyor ve parmağın üstünde açılıyor
- Yer: `habits/HabitFormPage.jsx:175,289-387,460-462` · Kural: UI-12 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: "Yapmak / Bırakmak istiyorum" ve kategori kapalı bölümde; açılınca içerik PLAN kartının üstünde belirdiği için görünmüyor.
- Düzeltme: Tür seçimi adın hemen altında hep görünsün; açılan bölüm düğmenin altında açılsın.

### UX-411 · Orta · Kısmen · Form modal gibi ama sekme çubuğu açık, Kaydet ekranın dışında kalıyor
- Yer: `App.jsx:188-191`, `habits/HabitFormPage.jsx:247-255`, `ui/theme.css:247`, `habits/LibraryPage.jsx:51-59` · Kural: UI-08, UI-10 · İlk: 2026-12-18
- Sorun: Sekmeye dokunmak girilenleri uyarısız siliyor (bkz. UX-135); başlık yapışkan olmadığı için uzun formun altındayken "Ekle" görünmüyor.
- Yapıldı (2026-12-22): Formda sekme çubuğu yok, Kaydet altta sabit. Kalan: Kütüphane.
- Düzeltme: Form ve Kütüphane'de sekme çubuğunu gizle ya da `.nav-bar` yapışkan olsun.

### UX-412 · Orta · Açık · Form ↔ Kütüphane döngüsü, kaydettikten sonra belirsiz dönüş
- Yer: `habits/HabitFormPage.jsx:232,264-274`, `habits/LibraryPage.jsx:29,66-75` · Kural: UI-10 · İlk: 2026-12-18
- Düzeltme: Bu iki bağlantıda `replace`; kayıttan sonra açık bir hedef ve "Eklendi"; geçmiş yoksa `/aliskanliklar`.

### UX-413 · Orta · Açık · "Ne zaman" yardım yazısı olmayan bir sıralama vaat ediyor
- Yer: `habits/HabitFormPage.jsx:426-436`, `tabs/TodayPage.jsx:285-287`, `server/src/infrastructure/repositories/PgHabitRepository.js:95` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Ya Bugün bağa göre sıralasın ya da metin gerçeği söylesin.

### UX-414 · Orta · Düzeltildi (2026-12-22, #245) · Ölçüm seçenekleri "Bırakmak" alışkanlıklarında etkisiz
- Yer: `habits/HabitFormPage.jsx:345-385`, `habits/habitMeta.js:143-145`, `tabs/TodayPage.jsx:182-194` · Kural: UI-17 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Bırakmakta Miktar, Süre, Ortalama seçilip hedef girilebiliyor ama Bugün'de yalnızca "Bugün başardım" kalkanı oluyor; "Ortalama" ölçümlü yapmak alışkanlığı da yalnızca tamamlandı oluyor.
- Düzeltme: Yalnızca etkisi olan seçenekleri göster.

### UX-415 · Orta · Açık · Kategori yönetimi dağınık; ad değiştirme yok
- Yer: `habits/HabitsPage.jsx:80-104,230,267-276`, `habits/HabitFormPage.jsx:313-331` · Kural: UI-13 · İlk: 2026-12-18
- Sorun: Kategoriler yalnızca "Düzenle" modunda ve tek işlem "Sil"; yeni kategori formun gizli bölümünde; silip aynı adla açınca alışkanlıklar geri bağlanmıyor ama metin bunu ima ediyor; 30 sınırı görünmüyor.
- Düzeltme: Alışkanlıklar'da hep görünen "Kategoriler" satırı: ekle, adını değiştir, sil, sayı/sınır.

### UX-416 · Orta · Açık · Hata olunca "Tekrar dene" yok; detayda ay değiştirirken hata bütün sayfayı siliyor
- Yer: `habits/HabitsPage.jsx:119-131,216-249`, `habits/ArchivePage.jsx:21-29,101`, `habits/HabitDetailPage.jsx:27-44` · Kural: UI-06 · İlk: 2026-12-18
- Sorun: Ay okuna art arda basınca gösterge yok ve geç gelen yanıt yanlış ayı gösterebiliyor.
- Düzeltme: Her hatada "Tekrar dene", ay hatası takvim kartında, eski veriyi koru, eski yanıtları yok say.

### UX-417 · Orta · Açık · İkon seçici ekran okuyucuya İngilizce kimlikleri okutuyor
- Yer: `habits/HabitFormPage.jsx:294-309`, `habits/habitMeta.js:51-90` · Kural: UI-16 · İlk: 2026-12-18
- Düzeltme: `PICKER` öğelerine Türkçe etiket, grup `radiogroup`.

### UX-418 · Düşük · Açık · Adımlayıcı düğmeleri: "Arttır" yazım hatası, hangi alana ait belirsiz
- Yer: `habits/HabitFormPage.jsx:133,150` · Kural: UI-16, UI-17 · İlk: 2026-12-18
- Düzeltme: "Günlük hedef: artır / azalt", değeri `aria-live` ile duyur.

### UX-419 · Düşük · Açık · Toplu seçim ve sıralama ekran okuyucuda gürültülü
- Yer: `habits/HabitsPage.jsx:13-28,48-59`, `habits/ArchivePage.jsx:108-110`, `habits/BulkSelect.jsx:30-36` · Kural: UI-11, UI-16 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: Satır tek `role="checkbox"`, taşıyınca yeni sıra duyurulsun.

### UX-420 · Düşük · Açık · Geçmiş ay için "Bu ay"; arşivdeki alışkanlıkta "Arşivle" yeniden çıkıyor
- Yer: `habits/HabitDetailPage.jsx:155-178`, `server/src/application/habits/habitUseCases.js:226-228`, `server/src/infrastructure/repositories/PgHabitRepository.js:194-200` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Metin seçili aya göre; arşivdekinde "Arşivde" etiketi ve "Geri getir".

### UX-421 · Düşük · Açık · Arşiv geçmişi görünmüyor; yıl yok; "Bırakmak" için "yapıldı" yazıyor
- Yer: `habits/ArchivePage.jsx:8,96-120` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Satıra dokununca salt okunur detay, "Mart 2026", bırakmakta "40 gün uzak durdun", toplu "Geri getir".

### UX-422 · Düşük · Açık · Gün seçicide tek harfli günler ayırt edilemiyor
- Yer: `habits/HabitFormPage.jsx:395-405`, `ui/theme.css:357,411` · Kural: UI-04, UI-17 · İlk: 2026-12-18
- Sorun: "P S Ç P C C P"de üç P ve iki C ayırt edilmiyor (dokunma alanı UX-134).
- Düzeltme: Uygulama genelinde iki harfli kısaltma ("Pt Sa Ça Pe Cu Ct Pz").

### UX-423 · Düşük · Açık · Uzun ve boşluksuz adlar listede taşabiliyor
- Yer: `habits/HabitsPage.jsx:55,62`, `habits/ArchivePage.jsx:115`, `habits/HabitFormPage.jsx:282`, `ui/theme.css:345` · Kural: UI-01 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: Ad gösteren her yerde `overflow-wrap: anywhere`, ortak bir `.name` sınıfı.

### UX-424 · Düşük · Açık · Küçük form eksikleri
- Yer: `habits/HabitFormPage.jsx:261,270,324-331,360`, `habits/LibraryPage.jsx:61-64,101-104` · Kural: UI-12 · İlk: 2026-12-18
- Sorun: Yeni kategori kutusuna odak gitmiyor, Enter eklemiyor, istek sürerken "Ekle" tepki vermiyor; ad alanında `enterKeyHint` yok; Kütüphane araması `type="search"` değil; bölüm başlığı aramada toplam sayıyı gösteriyor; "34 öneri" koda gömülü.
- Düzeltme: Küçük `<form>`, sayılar `LIBRARY`'den.

---

## 5. Gelişim, odak ve sakinlik

### UX-501 · Yüksek · Düzeltildi (2026-12-21, #217) · iPhone'da odak süresinin bittiği uygulama açıkken bile fark edilmiyor
- Yer: `focus/FocusPage.jsx:53,302-303`, `core/sound.js:9` · Kural: UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: Ekran "süre bitince ses çalar ve telefonun titrer" diyor; iPhone'da titreşim yok, `ambient` ses oturumu sessiz modda çalmıyor.
- Düzeltme: Haptics ve yerel bildirim (UX-007); metni gerçekle eşitle.

### UX-502 · Yüksek · Düzeltildi (2026-12-21, #215) · Odak sayfasından çıkınca seans görünmez oluyor ve süre dolunca bitmiyor
- Yer: `focus/useFocusTimer.js:49-51`, `focus/FocusPage.jsx:301-305`, `tabs/TabsLayout.jsx:11-16` · Kural: UI-15 · İlk: 2026-12-18
- Sorun: Sayaç yalnızca Odak sayfası açıkken çalışıyor; Bugün'e geçen kullanıcı bitişi duymuyor, seans ancak geri dönünce kaydediliyor, arada Gelişim eksik sayı gösteriyor.
- Düzeltme: Sayacı uygulama düzeyinde bir sağlayıcıya taşı, seans sürerken sekme çubuğunda ya da üstte "Odak 12:30".

### UX-503 · Yüksek · Düzeltildi (2026-12-21, #226) · Kaydedilemeyen odak seansı onaysız siliniyor, yeniden denenmiyor
- Yer: `focus/useFocusTimer.js:44,85-91`, `focus/FocusPage.jsx:178-186,211,292-300` · Kural: UI-15 · İlk: 2026-12-18
- Sorun: Kayıt hatasında "Yeni seans hazırla" 50 dakikalık seansı sormadan siliyor; kayıt yoldayken uygulama kapanırsa ne hata ne "Tekrar dene" çıkıyor; "Bitti/Bitmedi" cevabının kaydedildiği belli değil.
- Düzeltme: Açılışta bekleyen kaydı yeniden dene; kaydedilmemiş seans varken onay; cevap kaydedilince "Kaydedildi".
- 2026-12-20 (#204): kaydedilmemiş seans artık onaysız silinmiyor, cevabın kaydedildiği görünüyor. Kalan: kayıt yoldayken uygulama kapanırsa sonraki açılışta yeniden denenmiyor.

### UX-504 · Orta · Açık · Odak testinde "Testi bitir" tek dokunuşla testi siliyor ve ekran okuyucuya kapalı
- Yer: `focusTest/FocusTestPage.jsx:169-189,205-206` · Kural: UI-16 · İlk: 2026-12-18
- Sorun: "Ekranın herhangi bir yerine dokun" diyen alanın içinde; hızlı tepki veren parmak 2:50'deki testi siliyor; "Bitir" kaydetme gibi okunuyor; `role="button"` içinde düğme olduğu için VoiceOver ulaşamıyor.
- Düzeltme: Adı "Testten çık", onaylı ya da basılı tutarak; dokunma alanının dışında ayrı bir çubukta.

### UX-505 · Orta · Açık · Odak testinin uyaranı açık temada neredeyse görünmüyor, ölçüm temaya bağlı
- Yer: `ui/theme.css:651,655` · Kural: UI-02 · İlk: 2026-12-18
- Sorun: Turuncu sayaç açık zeminde 1.84:1, koyu zeminde 9.63:1; haftalık puan karşılaştırıldığı halde tema değişince ölçüm değişiyor.
- Düzeltme: Test ekranını her temada aynı çiz (sabit koyu zemin ya da ≥7:1 token).

### UX-506 · Orta · Açık · Aylık grafikte gün çubukları ~7 px genişliğinde
- Yer: `tabs/ProgressChart.jsx:17-19,163-169`, `tabs/ProgressPage.jsx:72-74`, `ui/theme.css:454` · Kural: UI-04 · İlk: 2026-12-18
- Düzeltme: Parmak sürükleyerek gün seçme ya da ay görünümünde varsayılan Isı (takvim).

### UX-507 · Orta · Açık · Gelişim kartının üst satırı 375 px'e sığmıyor; grafik seçici iOS'ta yakınlaştırıyor
- Yer: `tabs/ProgressPage.jsx:454-470`, `ui/theme.css:461-462`, `web/index.html:5` · Kural: UI-04, UI-12 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: "%100" + nowrap etiket + "Çubuk" seçici ~355 px, alan ~311 px; seçici 28 px yükseklikte ve 14 px yazılı (iOS 16 px altında yakınlaştırır).
- Düzeltme: Seçici kendi satırında, 44 px dokunma alanı, 16 px yazı.

### UX-508 · Orta · Açık · Ruh hali noktaları yalnızca renkle ayrılıyor, "zor" kırmızı
- Yer: `tabs/ProgressPage.jsx:20-25`, `tabs/ProgressChart.jsx:26,166,199`, `ui/theme.css:459` · Kural: UI-03, UI-18 · İlk: 2026-12-18
- Düzeltme: Dört şekil ya da simge, renkler tokenlardan, "zor" için nötr ton.

### UX-509 · Orta · Açık · Hatırlatıcı penceresi odak seansının ortasında çıkabiliyor
- Yer: `reminder/Reminder.jsx:21` · Kural: UI-20 · İlk: 2026-12-18
- Sorun: Yasak liste yalnızca `/odak-testi` ve `/baslangic`; Ekran süresi sayfası "Odakta sessizlik" vaat ediyor.
- Düzeltme: Seans sürerken `/odak-seansi`'yi listeye ekle, hatırlatmayı seans bitince göster.

### UX-510 · Orta · Açık · Duraklama önizlemesi olmayan bir kaydı vaat ediyor
- Yer: `calm/PausePreviewPage.jsx:7-9`, `tabs/ProgressPage.jsx:413-638` · Kural: UI-17 · İlk: 2026-12-18
- Sorun: "Vazgeçtiğin Gelişim ekranına kaydedilir" ve "5 dakika dolunca haber verilir" diyor; Gelişim vazgeçme göstermiyor, sunucunun gönderdiği `cravings` web'de okunmuyor.
- Düzeltme: "Yakında" ve gelecek zaman ya da Gelişim'e "Vazgeçtiğin anlar" kartı.

### UX-511 · Orta · Açık · 21 günlük program not almayı istiyor ama araç vermiyor; "kolay görev" çoğu güne uymuyor
- Yer: `calm/programData.js:5,11,18,25,34`, `calm/ProgramPage.jsx:81-95` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Ölçüm günlerinde "Ekran süresini aç" ve sayı alanı; her günün kendi kolay hali, olmayan günde düğme yok.

### UX-512 · Orta · Açık · Odak testi ve program nereden açılırsa açılsın Bugün'e dönüyor
- Yer: `focusTest/FocusTestPage.jsx:24-26,250-252`, `calm/ProgramPage.jsx:26`; girişler `tabs/ProgressPage.jsx:133`, `onboarding/GuidePage.jsx:10`, `habits/LibraryPage.jsx:78` · Kural: UI-10 · İlk: 2026-12-18
- Düzeltme: Geçmişe ya da `from`'a göre dön, etiket o sayfanın adı.

### UX-513 · Orta · Açık · Program gün düğmelerinde durum yalnızca renkle, koyu temada kontrast düşük
- Yer: `calm/ProgramPage.jsx:128-141`, `ui/theme.css:96,412` · Kural: UI-02, UI-03 · İlk: 2026-12-18
- Sorun: Biten gün yeşil (#30d158) üstünde beyaz tik (~2:1); ekran okuyucu bitip bitmediğini söylemiyor; hazır `aria-pressed` kuralı kullanılmıyor.
- Düzeltme: `aria-pressed`, etikete "tamamlandı/bugün", yazı rengi `--strong-fg`.

### UX-514 · Orta · Açık · Grup gelişimi diğer üyelerin yüzdesini herkese gösteriyor
- Yer: `progress/GroupProgress.jsx:23-43,59-73`, `tabs/ProgressPage.jsx:526` · Kural: UI-18 · İlk: 2026-12-18
- Sorun: Kişisel Gelişim sayfasında her üyenin "Bu haftaki payı %8", "Etkin olduğu günler %20" bilgisi; ayrılanlar bile listede. Sıralama tablosu gibi kıyas yaratıyor.
- Düzeltme: Grubun toplamı ve "senin katkın"; üye ayrıntısı proje sayfasında ve yargılamayan dille.

### UX-515 · Düşük · Açık · Yılın günleri: hata olunca "Tekrar dene" yok, halkaların günü okunmuyor
- Yer: `progress/ChainPage.jsx:16-21,49,67-68,94-101` · Kural: UI-06, UI-03 · İlk: 2026-12-18
- Düzeltme: "Tekrar dene"; 7 sütunlu takvim ya da dokununca tarih; "gün kolay haliyle".

### UX-516 · Düşük · Açık · Paylaş veri yokken sessizce çalışmıyor, "ortalama — tamamladım" paylaşılıyor
- Yer: `tabs/ProgressPage.jsx:311,423` · Kural: UI-07 · İlk: 2026-12-18
- Düzeltme: Veri yokken düğme kapalı, boş ortalama paylaşılmasın.

### UX-517 · Düşük · Açık · Excel penceresi ve dosyası yanlış ya da eksik bilgi veriyor
- Yer: `tabs/ProgressPage.jsx:297,345-359,386,400`, `tabs/progressExcel.js:106` · Kural: UI-17 · İlk: 2026-12-18
- Sorun: "Grup gelişimi sayfasında…" her durumda yazıyor; "Ortalama tepki" sütununda ortanca var; bir proje hata verirse dosya hiç inmiyor.
- Düzeltme: Koşullu metin, "Ortanca tepki (ms)", grup verisi alınamazsa onsuz üret.

### UX-518 · Düşük · Açık · Odak sırasındaki görev penceresinde "Kaydet" yanıltıcı
- Yer: `focus/FocusPage.jsx:222-243` · Kural: UI-05 · İlk: 2026-12-18
- Düzeltme: Anında uygulanan değişikliklerde yalnızca "Bitti".

### UX-519 · Düşük · Açık · Odak testi sonucu başlangıç testiyle karşılaştırıyor
- Yer: `focusTest/FocusTestPage.jsx:216-219`, `tabs/ProgressPage.jsx:151` · Kural: UI-17 · İlk: 2026-12-18
- Sorun: 1 dakikalık başlangıç ile 3 dakikalık haftalık test kıyaslanıp yanıltıcı düşüş gösteriliyor; Gelişim ise bilerek kıyaslamıyor.
- Düzeltme: Yalnızca önceki haftalık testle karşılaştır.

### UX-520 · Düşük · Açık · Ekran süresi sayfasında eski hata kalıyor, izin verilmişken "Bağlan" görünüyor
- Yer: `calm/ScreenTimePage.jsx:16-30,53` · Kural: UI-06 · İlk: 2026-12-18
- Düzeltme: Başarıda hatayı temizle; izin durumu başta "bilinmiyor" ve iskelet.

### UX-521 · Düşük · Açık · Grup gelişiminde "Tekrar dene" seçili projeyi sıfırlıyor
- Yer: `progress/GroupProgress.jsx:110-117` · Kural: UI-06 · İlk: 2026-12-18
- Düzeltme: "Tekrar dene" aynı isteği yinelesin; karta anlaşılır cümle.

### UX-522 · Düşük · Açık · Öneri kartının tonu suçlayıcı, "Şimdi değil" kalıcı gizliyor
- Yer: `tabs/ProgressPage.jsx:411,556-564`, `server/src/application/progress/progressUseCases.js:213` · Kural: UI-18 · İlk: 2026-12-18
- Düzeltme: "Pazartesileri X zorlaşıyor gibi; kolay hali yardımcı olabilir"; "Şimdi değil" 14 gün sonra geri gelsin.

---

## 6. Gruplar, oyunlar, sınıflar

### UX-601 · Yüksek · Düzeltildi (2026-12-21, #228) · Ödev teslimi not yazmadan yapılamıyor, pencere hangi ödev olduğunu göstermiyor
- Yer: `workspace/ActivityPage.jsx:378-386,843,1009` · Kural: UI-12 · İlk: 2026-12-18
- Düzeltme: Dosya, fotoğraf ya da not varsa düğme açık; not isteğe bağlı; `ReportSheet`'e `quote={sheet.submit.text}`.

### UX-602 · Yüksek · Düzeltildi (2026-12-21, #218) · Süzgeç açıkken "Daha fazla göster" ile açılan kayıtlar her 20 sn'de kayboluyor
- Yer: `workspace/ActivityPage.jsx:69,83`, `workspace/ReportFilter.jsx:13-31` · Kural: UI-06 · İlk: 2026-12-18
- Sorun: `useReportSearch`'e `version` olarak nesnenin kendisi veriliyor; her yoklamada arama yeniden atılıyor ve liste ilk sayfaya dönüyor.
- Düzeltme: Değişince artan bir sayı kullan; yoklama yüklenen sayfaları silmesin.

### UX-603 · Orta · Açık · "Duyuru yaz" ve "Not yaz" "Ne yaptın?" penceresini açıyor
- Yer: `workspace/ActivityPage.jsx:187-188,345-351,843-850,908` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Rol ve eyleme göre başlık, yer tutucu, düğme ve bildirim; duyurular üstte sabit.

### UX-604 · Orta · Açık · Oyundan geri dönünce hep Gruplar listesine gidiliyor
- Yer: `games/GamePage.jsx:85-86,92`, `tabs/NewsSheet.jsx:47` · Kural: UI-10 · İlk: 2026-12-18
- Düzeltme: `state.from` yoksa `/arkadaslar/grup/${game.circleId}`.

### UX-605 · Orta · Açık · Rakip oyunu bıraktığında sırası gelen oyuncu bunu görmüyor
- Yer: `games/GamePage.jsx:41`, `server/src/application/games/gameUseCases.js:125-128` · Kural: UI-06 · İlk: 2026-12-18
- Düzeltme: Sıra bendeyken de seyrek yokla ya da öne gelince yenile; bitmiş oyuna hamle hatasında sonucu göster.

### UX-606 · Orta · Açık · Dürtme bandında "Sonra" dürtüyü kalıcı kapatıyor
- Yer: `friends/PokeBanner.jsx:61-70,222-224` · Kural: UI-17 · İlk: 2026-12-18
- Düzeltme: Adı "Kapat" ya da "Sonra" okundu işaretlemesin.

### UX-607 · Orta · Açık · Ödev metninde Enter teslim günü seçilmeden ödevi veriyor
- Yer: `classes/Homework.jsx:144,149-152`, `ui/AutoGrowText.jsx:27-30` · Kural: UI-12 · İlk: 2026-12-18
- Düzeltme: Teslim günü metnin üstünde ya da Enter sonraki alana.

### UX-608 · Orta · Açık · Tek arkadaşlı grupta oyun kutusu kural göstermeden hemen oyun açıyor
- Yer: `friends/FriendsPage.jsx:327-331,422` · Kural: UI-12 · İlk: 2026-12-18
- Sorun: Arkadaşa "sıra sende" gidiyor; iki arkadaşta aynı kutu seçim penceresi açıyor.
- Düzeltme: Her durumda oyun penceresi, tek arkadaş seçili gelsin.

### UX-609 · Orta · Açık · Davet sayfası yüklenirken boş, "Daveti reddet" bir şey reddetmiyor
- Yer: `friends/InvitePage.jsx:34,59,64,80-82` · Kural: UI-06, UI-17 · İlk: 2026-12-18
- Sorun: "Gruptakiler" davet edeni ada göre ayıklıyor (aynı adlı biri düşüyor); hesabı olmayan kişi giriş ekranında davet bilgisi görmüyor; oyun adları elle yazılmış.
- Düzeltme: İskelet; "Şimdi değil" ya da gerçek ret; kimliğe göre ayıkla; girişte "Bir gruba davet edildin".

### UX-610 · Orta · Açık · Kapalı "Kaydet/Kur/Katıl" düğmeleri nedenini söylemiyor
- Yer: `workspace/Workspace.jsx:141-142,213`, `workspace/ActivityPage.jsx:1045,1078`, `friends/AddGroupSheet.jsx:153,198` · Kural: UI-12 · İlk: 2026-12-18
- Sorun: Konu ve kod için ipucu yok; değişiklik yokken "Kaydet" boş istek gönderip "Kaydedildi" diyor.
- Düzeltme: Eksiği düğmenin altına yaz; değişiklik yoksa Kaydet kapalı.

### UX-611 · Orta · Açık · Proje fikri çipi yazılan tanımı sormadan siliyor
- Yer: `workspace/Workspace.jsx:186-200` · Kural: UI-08 · İlk: 2026-12-18
- Düzeltme: Alanlar doluysa sor ya da "Geri al".

### UX-612 · Orta · Açık · Dosyaya dokununca uygulamadan çıkılıyor
- Yer: `workspace/ActivityPage.jsx:810-818` · Kural: UI-10, UI-14 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: `window.location.assign(url)` uygulamanın kendisini dosya adresine götürüyor; PWA'da geri düğmesi olmayabilir, süzgeç ve sayfalar kayboluyor.
- Düzeltme: Web'de yeni sekme, Capacitor'da Browser eklentisi.

### UX-613 · Orta · Açık · Grup silinince ya da üye çıkarılınca sayfa çıkışsız kalıyor
- Yer: `classes/ClassPage.jsx:29-41,79-80`, karşılaştırma `friends/FriendsPage.jsx:365-370` · Kural: UI-06 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: 403/404'te "Bu gruba artık erişimin yok · Gruplar'a dön", yoklamayı durdur.

### UX-614 · Düşük · Açık · Dosya yüklemede ilerleme görünmüyor
- Yer: `workspace/ActivityPage.jsx:112-123,1010` · Kural: UI-07 · İlk: 2026-12-18
- Düzeltme: "Dosya 2/3 yükleniyor…".

### UX-615 · Düşük · Açık · Gizlilik ve paylaşım anahtarları sunucu cevabına kadar oynamıyor
- Yer: `friends/FriendsPage.jsx:310-320,568`, `classes/ClassPage.jsx:120-124` · Kural: UI-07 · İlk: 2026-12-18
- Düzeltme: Anahtar hemen dönsün, istekte kilitli, hatada geri dönüp bildirsin.

### UX-616 · Düşük · Açık · Saniye sayan geri sayım, kırmızı aciliyet ve oyun serisi
- Yer: `workspace/Countdown.jsx:21-28,31-47`, `workspace/Workspace.jsx:118-122`, `games/GamePage.jsx:125-129` · Kural: UI-18 · İlk: 2026-12-18
- Düzeltme: Gün ve saat (son saatte dakika), nötr ton; tek başına oyunda seri yerine "buldun/oynadın".

### UX-617 · Düşük · Açık · Grup ekranlarında metin kusurları
- Yer: `friends/AddGroupSheet.jsx:64`, `workspace/ActivityPage.jsx:136,270,370,500`, `friends/FriendsPage.jsx:82`, `classes/LockedBanner.jsx:12` · Kural: UI-17 · İlk: 2026-12-18
- Sorun: "Sen öğretmen olursun: ders açar, ödev verir…" şahıs karışık; "TESLİMLERİN VE DUYURULAR"; "Caner adlı arkadaşını dürt"; "İş boşa çıktı"; alıntı penceresi "Revize edildi" ile dolu açılıyor; "Yenile" belirsiz.
- Düzeltme: Tam ve düzgün cümleler, `accusative()` ile "Caner'i dürt", "Paketi yenile".

### UX-618 · Düşük · Açık · Grup ekranlarında ekran okuyucu: ayırt edilemeyen düğmeler, renkle sahiplik
- Yer: `workspace/ActivityPage.jsx:323`, `games/boards.jsx:105-107`, `friends/FriendsPage.jsx:94` · Kural: UI-03, UI-16 · İlk: 2026-12-18
- Sorun: Her satırda aynı "Paylaşım seçenekleri"; kart eşleştirmede kartın kime ait olduğu yalnızca renk; dürtme mesaj sayacı her tuşta okunuyor.
- Düzeltme: Satıra özel ad, "senin/rakibinin", sayacı sınıra yaklaşınca duyur.

### UX-619 · Düşük · Açık · Üye renkleri ve avatar harfleri düşük kontrastlı, sabit değerler
- Yer: `friends/FriendsPage.jsx:21-22,385`, `workspace/ActivityPage.jsx:31`, `friends/InvitePage.jsx:49`, `classes/Homework.jsx:54` · Kural: UI-01, UI-02 · İlk: 2026-12-18
- Düzeltme: Üye renkleri token, beyaz harfte 4.5:1 ya da koyu harf; `fontSize: 16` yerine `--fs-16`.

### UX-620 · Düşük · Açık · Kurucu gruptan ayrılamıyor; tek başına Gizli kelime yalnızca grup içinden açılıyor
- Yer: `classes/ClassPage.jsx:172-173`, `friends/FriendsPage.jsx:514`, `games/WordStart.jsx:14` · Kural: UI-09, UI-13 · İlk: 2026-12-18
- Düzeltme: "Yöneticiliği devret ve ayrıl"; tek başına oyun Gruplar ya da Bugün'den de.

---

## 7. Profil, ayarlar, ödemeler

### UX-701 · Yüksek · Düzeltildi (2026-12-21, #238) · Modüller gerçekte özelleştirilemiyor
- Yer: `server/src/domain/Prefs.js:40-50,129`, `core/PrefsContext.jsx:9,44`, `tabs/TabsLayout.jsx:11-16`, `friends/FriendsPage.jsx:414-417,486-489`, `tabs/ProgressPage.jsx:368-369,526-540`, `focus/FocusPage.jsx:214`, `focusTest/FocusTestPage.jsx:320` · Kural: UI-13 · İlk: 2026-12-18
- Sorun: Modül ekranı kaldırılmış; sunucu `ALWAYS_ON` ile odak, gruplar, program, akşam, ayrıntılı gelişim ve diğerlerini her okumada `true` yapıyor, yani web'deki `modDetailed`/`modFocus` kontrolleri ölü kod. Sekmeler ve modüller gizlenemiyor; kişiselleştirme yalnızca Bugün kutularıyla ve onu Profil'den bulmak mümkün değil. Tek gerçek anahtar (Oyunlar) bir grubun sayfasının ortasında ama bütün grupları etkiliyor ve başkalarının sana oyun açmasını da engelliyor. Ürün hedefi "özellik kaybetmeden özelleştirme" karşılanmıyor.
- Düzeltme: Profil'e "Ana ekran ve modüller": Bugün düzenine kısayol, sekme görünürlüğü, modül anahtarları (Oyunlar dahil); kapatmak yalnızca girişleri gizlesin ve bunu söylesin. Ya modülleri geri aç ya da ölü bayrakları ve kontrolleri kaldır; bir özelliğe giden bağlantılar onu çizen bayrağa baksın.

### UX-702 · Yüksek · Düzeltildi (2026-12-21, #221) · "Yakında" bildirimleri varsayılan açık, seri hatırlatması herkese gelecek
- Yer: `server/src/domain/Prefs.js:25-28`, `profile/notifTypes.js:30-34`, `profile/NotificationsPage.jsx:63-64` · Kural: UI-18 · İlk: 2026-12-18
- Sorun: Sabah, seri ("o gün hiçbir alışkanlık yapmadıysan") ve akşam bildirimleri henüz çalışmıyor ama açık; yayına çıktıkları gün ekranı hiç görmemiş herkese günde 3 bildirim başlar.
- Düzeltme: Varsayılanı `false`; çalışmayanlara anahtar yerine "Hazır olunca haber ver"; seri metnini suçlamayan dile çevir.

### UX-703 · Yüksek · Düzeltildi (2026-12-21, #225) · 2FA durumu alınamazsa "Yok" diyor, bağlı uygulamanın yerine yenisi kurulabiliyor
- Yer: `profile/ProfilePage.jsx:278-282,459-461`, `profile/TwoFactorSheet.jsx:122-150`, `server/src/application/auth/twoFactor.js:125-140` · Kural: UI-06 · İlk: 2026-12-18
- Sorun: Hata sessizce yutuluyor, `Boolean(null)` "Doğrulama uygulaması: Yok" ve "bağla" gösteriyor; kuran kullanıcının eski doğrulayıcısı uyarısız geçersiz kalıyor.
- Düzeltme: Bilinmeyen durumda "Durum alınamadı · Tekrar dene", kurulum düğmesi gizli; pencere açılınca durumu yeniden iste.
- 2026-12-21 (#220): durum alınamazsa "Bilinmiyor" ve "Tekrar dene"; durum bilinmeden kurma düğmesi yok. Kalan: sunucu bağlı doğrulayıcı varken yeni kurulumu uyarısız kabul ediyor.

### UX-704 · Orta · Açık · 2FA kurulum anahtarı kopyalanınca ekrandan kalıcı kayboluyor
- Yer: `profile/TwoFactorSheet.jsx:45-52,74-76` · Kural: UI-07 · İlk: 2026-12-18 · cihazda doğrula
- Sorun: `copied` sıfırlanmıyor; `otpauth://` doğrulama uygulaması yoksa bir şey yapmıyor ve açıklama yok.
- Düzeltme: Anahtar hep görünsün, "Kopyalandı" 2 sn rozet; bağlantı açılmazsa ne yapılacağı yazılsın.

### UX-705 · Orta · Açık · Bildirim izni bağlamsız isteniyor, durumlar yanlış anlatılıyor
- Yer: `payments/PaymentsPage.jsx:130,183-184`, `profile/NotificationsPage.jsx:19-23`, `profile/ProfilePage.jsx:376`, `core/push.js:44-50` · Kural: UI-19 · İlk: 2026-12-18
- Sorun: "Kaydet"te sistem izni açıklamasız çıkıyor (iOS'ta reddedilen izin bir daha sorulamaz); izin yokken ödeme penceresi "bildirim gelmeyecek" demiyor; sorulmamış ve desteklenmeyen durumlar da "İzin verilmedi".
- Düzeltme: Önce uygulama içi açıklama ve "İzin ver"; dört durum için ayrı metin.

### UX-706 · Orta · Açık · Ödeme formunda alan adları yalnızca yer tutucuda
- Yer: `payments/PaymentsPage.jsx:150,233-241,260` · Kural: UI-05, UI-12 · İlk: 2026-12-18
- Sorun: Düzenlerken bütün alanlar dolu ve hangisinin ne olduğu görünmüyor; gün için 1-31 sınırı ve kısa aylar söylenmiyor; form her seferinde servis ızgarasıyla açılıyor.
- Düzeltme: `Field` ile görünür etiket, 1-31, "Kısa aylarda ayın son günü", tür seçilmeden ızgara yok.

### UX-707 · Orta · Açık · Çıkış, hesap silme ve sıfırlamada bekleme ve sonuç bildirimi yok
- Yer: `profile/ProfilePage.jsx:239-241,469-480`, `core/AuthContext.jsx:64-71` · Kural: UI-07 · İlk: 2026-12-18
- Düzeltme: "Çıkılıyor…" ve kilit; sonraki ekranda bir kez "Hesabın silindi" / "Verilerin sıfırlandı".

### UX-708 · Orta · Açık · Silme penceresi kaybolacakları eksik anlatıyor
- Yer: `profile/ProfilePage.jsx:176,252` · Kural: UI-09 · İlk: 2026-12-18
- Sorun: Düzenli ödemeler, lisans kodu ve kullanıcının yönettiği gruplar yazmıyor; "önce verilerini indir" diyor ama düğme yok. (Yönetilen grupların sunucuda ne olduğu doğrulanmadı.)
- Düzeltme: Hepsini say, pencereye "Verilerimi indir".

### UX-709 · Orta · Açık · Görünüm ayarları üç satıra bölünmüş, tema cihazda, cam/palet hesapta
- Yer: `profile/ProfilePage.jsx:347-357,403-425`, `core/theme.js:7,12,41-44`, `core/PrefsContext.jsx:23-26` · Kural: UI-05 · İlk: 2026-12-18
- Sorun: Dört görünüm tek yerde önizlemeli seçilemiyor; başka cihazda görünüm yarım geliyor; çıkışta temizlenmediği için aynı cihazdaki sonraki kişi öncekinin görünümüyle açılıyor.
- Düzeltme: Tek "Görünüm" sayfası (tema, düz/cam önizlemeli, palet), tema da hesapta.

### UX-710 · Orta · Açık · Bildirimler ve Paketler'in geri bağlantısı hep Profil'e dönüyor
- Yer: `profile/NotificationsPage.jsx:46`, `tabs/NewsSheet.jsx:111`, `packages/PackagesPage.jsx:35`, `classes/ClassPage.jsx:95`, `workspace/ActivityPage.jsx:172` · Kural: UI-10 · İlk: 2026-12-18
- Düzeltme: Geçmişe ya da `state.from`'a dön; kod girilince ilgili gruba dönmeyi öner.

### UX-711 · Orta · Açık · Paketler: kodun nereden alınacağı yazmıyor
- Yer: `packages/PackagesPage.jsx:36-39,72-74,89`, `packages/RedeemSheet.jsx:31-33` · Kural: UI-22 · İlk: 2026-12-18
- Sorun: Kodu olmayan kullanıcı çıkmazda; iOS'ta uygulama dışı satın alınan kodla özellik açmak App Store kuralları açısından riskli (değerlendirme gerekir); uzatmada da "Grup paketi açıldı" diyor.
- Düzeltme: Kod alma yolu ve iletişim; iOS satış modeli kararı; uzatmada "Süren … tarihine uzatıldı".

### UX-712 · Orta · Açık · Paketler ve 2FA kurulumunda hata olunca "Tekrar dene" yok
- Yer: `packages/PackagesPage.jsx:40-41`, `profile/TwoFactorSheet.jsx:38-43,65` · Kural: UI-06 · İlk: 2026-12-18
- Düzeltme: Ortak `ErrorState` ile yerinde "Tekrar dene".

### UX-713 · Orta · Açık · "Yakında" içerikleri dört yere dağılmış, Ekran süresi Profil'de yok
- Yer: `profile/PlannedPage.jsx:43-45`, `calm/ScreenTimePage.jsx:6-10`, `profile/notifTypes.js:30-34`, `onboarding/GuidePage.jsx:11`, `tabs/TabsLayout.jsx:15` · Kural: UI-13, UI-17 · İlk: 2026-12-18
- Düzeltme: "Yakında" tek yerde; Ekran süresi Profil › Uygulama'da (yalnızca telefon uygulamasında).

### UX-714 · Düşük · Açık · Renk paleti penceresinde iki kapatma düğmesi, geri dönüş yok
- Yer: `appearance/PaletteSheet.jsx:80,155-160,165-167` · Kural: UI-05, UI-08 · İlk: 2026-12-18
- Düzeltme: Tek "Bitti"; açılıştaki seçimi sakla ve "Sıfırla".

### UX-715 · Düşük · Açık · Ödemeler sayfası ortak bileşenler yerine kendi kopyalarını kullanıyor
- Yer: `payments/PaymentsPage.jsx:17-22,29,59,111-122,130`, `ui/theme.css:797` · Kural: UI-05 · İlk: 2026-12-18
- Sorun: Satırlar hatırlatıcı notunun turuncu sınıfını kullanıyor ve acil gibi görünüyor; boşken "0 ₺ / 0 ₺" boş durum metninin üstünde.
- Düzeltme: `list-card`/`list-row`, `.section-label`, `Alert`; boşken toplam kartı gizli.

### UX-716 · Düşük · Açık · Koyu marka renkleri ve sarı rozetler karanlık temada okunmuyor, profil harfi kayboluyor
- Yer: `payments/paymentData.js:18,25,28,36-37,42`, `ui/theme.css:473` · Kural: UI-02 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: Rozetlere `--edge` kenar, açık zeminli markalarda koyu simge; profil dairesi `--strong-bg/fg`.

### UX-717 · Düşük · Açık · Uzun e-posta adresi pencereden taşabilir
- Yer: `profile/EmailSheet.jsx:64,79-81` · Kural: UI-01 · İlk: 2026-12-18 · cihazda doğrula
- Düzeltme: Adresi `overflowWrap: 'anywhere'` olan bir öğeye al.

### UX-718 · Düşük · Açık · Profil'de destek satırı ve Kullanım Koşulları yok, sürüm elle yazılmış
- Yer: `profile/ProfilePage.jsx:385-400` · Kural: UI-22 · İlk: 2026-12-18
- Düzeltme: YASAL'a Kullanım Koşulları, UYGULAMA'ya "Destek ve geri bildirim", sürüm `import.meta.env`'den.
