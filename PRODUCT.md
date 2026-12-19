# Halka: ürün tanımı

Bu dosya Halka'nın ne olduğunu, kime yapıldığını ve nasıl hissettirmesi gerektiğini anlatır. Arayüze dokunan herkes (insan ya da Claude) bir ekran yazmadan önce bunu okur. Arayüz kuralları `web/CLAUDE.md`'de, açık bulgular `docs/ui-ux/BULGULAR.md`'de.

## Ne

Halka bir alışkanlık ve dijital denge (dopamin dengesi) uygulaması. Kullanıcı her gün küçük alışkanlıklarını işaretler, günün halkasını doldurur, odak seansı yapar, ekran süresini azaltır ve isterse bunu arkadaş grubu, sınıf ya da ekiple birlikte yapar.

- **Platform:** önce iOS (Capacitor ile telefon uygulaması), web/PWA yanında. Android çok sonra.
- **Arka uç:** Node + Express, Supabase Postgres (`server/`).

## Kime

Telefonunu fazla kullandığını düşünen, düzen kurmak isteyen ama kendini yargılanmış hissetmek istemeyen biri. Çoğu zaman günde birkaç kez, birkaç saniyeliğine açar: işaretler, kapatır. Uygulama bu kısa anı bozmamalı.

## İlkeler

1. **Şefkatli, suçlamayan.** Kaçırılan gün başarısızlık değildir. "Neden yapamadın" sorulmaz, seri kaygısı körüklenmez, başkalarıyla kıyas yapılmaz. Kolay hali yapmak da sayılır.
2. **Hızlı ve güvenilir.** Açılış birkaç saniyeyi geçmez, işaretleme tek dokunuştur, doğru satır işaretlenir, bağlantı yokken uygulama kullanıcıyı dışarı atmaz.
3. **Özelleştirilebilir ama özellik kaybettirmez.** Kullanıcı modülleri ve Bugün kutularını gizleyebilir; gizlenen bir özelliğin verisi silinmez ve ona kalıcı bir yoldan hâlâ ulaşılır.
4. **Söz verdiğini yapar.** Ekrandaki metin yalnızca gerçekten çalışan şeyi anlatır; hazır olmayan şey "yakında" diye ve gelecek zamanla yazılır.
5. **Önce iPhone.** Bir özellik telefon uygulamasında çalışmıyorsa bitmiş sayılmaz (bildirim, titreşim, dosya kaydetme, kamera).
6. **Herkes kullanabilir.** Büyük yazı, VoiceOver, renk körlüğü ve tek elle kullanım baştan düşünülür.

## Görünüm

- **Bugün:** düz ya da cam, her biri aydınlık ve karanlık (dört görünüm). Gövde yazısı Onest, giriş başlıkları ve marka adı Playfair italik (`.display`). Tokenlar `web/src/ui/theme.css`'te.
- **Planlanan yön (karar bekliyor):** Burak'ın belirttiği yön, uygulamanın tamamında çizgili defter kağıdı görünümü: serif başlıklar, daktilo yazısı ve `[x]` biçimli listeler. Önceki mor-pembe ve "fazla Apple" görünümlerin yerine düşünülüyor. Bu yön henüz koda geçmedi. Karar verilene kadar yeni ekranlar mevcut token sistemini kullanır; defter görünümü bir özellik PR'ının içinde başlatılmaz.

## Ses ve yazım

- Kullanıcıya "sen", uygulama kendinden "biz" diye söz eder.
- Kısa, tam cümleler; Türkçe karakterler eksiksiz.
- Başlık ve düğmelerde cümle düzeni ("Tekrar dene", "Grup ekle"). Büyük harfli küçük bölüm etiketleri CSS ile yapılır.
- Yol tarifinde `›`, ek ayıran kesme işareti `’`.

## Sözlük

Her kavram için tek kelime. Yeni metin yazarken buna uy; farklı bir kelime gerekiyorsa önce bu listeyi değiştir.

| Kavram | Kullan | Kullanma |
|---|---|---|
| Kullanıcının tekrar eden işi | alışkanlık | görev (görev yalnızca 21 günlük programın günlük işi ve grup türü sözcüğü) |
| Alışkanlığın küçük hali | kolay hali | mini |
| Günün bütün alışkanlıkları bitti | halkanı doldurdun, halka doldu | halkanı kapattın |
| Art arda en az bir alışkanlık yapılan günler | seri | zincir, "halkanı doldurduğun günler" |
| Birlikte ilerleyen kişiler | grup (sekme: Gruplar); türler: arkadaş grubu, sınıf, iş ekibi, kurs veya koçluk, topluluk veya kulüp | çember |
| Arkadaşa hatırlatma | dürt, dürtme | |
| Arkadaşa destek | destek ol | yanındayım |
| Ortak çalışma | ortak proje, yapılacak iş, paylaşım, teslim | |
| Kullanıcının kurduğu not | hatırlatıcı | hatırlat, not |
| Vakti gelince çıkan uyarı | hatırlatma | |
| Alışkanlığı listeden kaldırmak (geçmiş kalır) | arşivle, arşiv | |
| Geçici durdurma | ara ver (yalnızca program ve grup görünürlüğü) | |
| Kalıcı silme / yerleşimden çıkarma | sil / kaldır | |
| Diğer modüller | odak seansı, odak testi, gelişim, ekran süresi, düzenli ödemeler | |
| Hesap | e-posta, şifre, giriş yap, çıkış yap | mail, parola |

## Ne değildir

- Sosyal medya değildir: beğeni yarışı, sıralama tablosu, sonsuz akış yok.
- Cezalandıran bir takip aracı değildir: kırmızı alarm, saniye sayan geri sayım, kaybetme korkusu yok.
- Veri toplayan bir uygulama değildir: gereken kadar veri, KVKK envanteri `docs/kvkk-veri-envanteri.md`'de.
