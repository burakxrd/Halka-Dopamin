# halka

Alışkanlık ve dijital denge uygulaması: günlük halka, seriler, "canım çekiyor" nefes egzersizi, odak seansları, arkadaş grubu, birlikte oynanan oyunlar ve Ekran Süresi.

```
server/   Node + Express API (Clean Architecture) → Supabase Postgres
web/      React + Vite arayüzü (port 8080, /api isteklerini 3000'e yönlendirir)
web/android, web/ios   Capacitor ile telefon uygulamaları (aynı web arayüzü + yerel Ekran Süresi eklentisi)
.env      Tüm sunucu ayarları (git'e girmez)
```

## Hızlı başlangıç

Gerekenler: Node 20.6 veya üstü (`--env-file` için), bir Supabase projesi.

```bash
npm run install:all   # bağımlılıklar
cp .env.example .env  # (zaten varsa atla) ardından JWT_SECRET için: npm run secret
npm run db:migrate    # tabloları oluşturur; tekrar çalıştırmak güvenli
npm run dev:server    # http://localhost:3000
npm run dev:web       # http://localhost:8080  (ayrı terminalde)
```

### Supabase'i bağlamak

1. Supabase'de projeyi aç → **Connect** → **Session pooler** bağlantı adresini kopyala.
2. `.env` içinde `DATABASE_URL` alanına yapıştır. Adresteki `[YOUR-PASSWORD]` kısmını sil. Şifreyi `DB_PASSWORD='...'` alanına yaz; özel karakterleri kod kendisi kodlar.
3. `npm run db:migrate` → "Veritabani semasi hazir." görmelisin.
4. `npm run dev:server` → konsolda "Veritabani baglantisi tamam." çıkar. Tarayıcıdan `http://localhost:3000/api/health?db=1` adresi `{"ok":true,"db":true}` dönmeli.

Notlar:
- Sunucu, Supabase'e `postgres` rolüyle doğrudan bağlanır. Supabase Auth ve REST API kullanılmaz.
- Tüm tablolarda RLS açık ve politika yok. Bu sayede Supabase'in herkese açık REST API'si bu tablolara erişemez. Sunucu bundan etkilenmez.
- Kullanıcı verisinin sahibi sunucudur. Her sorgu `user_id` ile filtrelenir.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm test` | Sunucu testleri (domain, use-case, HTTP). Veritabanı gerekmez. |
| `npm run lint` | Web arayüzünde ESLint (React hooks kuralları dahil) |
| `npm run build` | Web arayüzünü `web/dist` klasörüne derler |
| `npm run check` | test + lint + build, hepsi birden |
| `npm start` | Üretim sunucusu. `web/dist` varsa arayüzü de aynı adresten sunar. |
| `npm run secret` | `JWT_SECRET` için rastgele değer üretir |

## Yayına alma (tek sunucu)

```bash
npm run install:all && npm run build && npm start
```

`.env` içinde şunları ayarla:
- `APP_URL`: sitenin gerçek adresi (şifre sıfırlama e-postasındaki bağlantı için).
- `TRUST_PROXY`: sunucunun önündeki vekil sayısı. Giriş, kayıt ve kod denemesi sınırları `req.ip`'ye dayanır; yanlış ayarda ya herkes tek kişi sayılır (biri herkesin girişini kilitler) ya da sahte `X-Forwarded-For` ile sınır aşılır.
  - Render, Railway, Fly ya da tek Nginx: `1`.
  - Cloudflare → Nginx → uygulama: Nginx'te `set_real_ip_from <Cloudflare IP aralıkları>; real_ip_header CF-Connecting-IP;` ve `proxy_set_header X-Forwarded-For $remote_addr;` (ekleme değil, üzerine yazma), uygulamada `1`. Sunucu Cloudflare'i atlayarak doğrudan erişilebiliyorsa bu ayar şarttır; yoksa başlık taklit edilir.
  - `true` kullanma: en soldaki, istemcinin yazdığı adrese güvenir.
  - Vekilden gelen istek yerel bir IP ile görünürse sunucu loglara `UYARI: vekilden gelen istegin IP'si ...` yazar.
- `SMTP_*`: boşsa geliştirmede şifre sıfırlama bağlantısı ve onay kodları sunucu konsoluna yazılır. Canlıda (`NODE_ENV=production`) yazılmaz, e-posta hiç gitmez; canlıda SMTP gerekir.
- Veritabanı sertifikası: `server/src/infrastructure/db/supabase-ca.crt` (Supabase Root 2021 CA, 2031'e kadar geçerli; herkese açık, gizli değil) repoda; bağlantının sertifikası ve sunucu adı doğrulanır. Yenisi gerekirse Supabase > sol menü **Database** > **Settings** > SSL Configuration > **Download certificate**. Dosya yoksa bağlantı şifreli ama doğrulanmaz, açılışta uyarı çıkar. Dosyayı eklemeden önce yerelde `npm run dev:server` ile `/api/health?db=1` cevabının `"db":true` olduğunu dene. `.env`'de `DB_SSL_CA` ile de verilebilir (dosya yolu ya da sertifikanın kendisi).

### Docker ve otomatik güncelleme

`main`'e sitede çalışan kodu (`server/`, `web/`, `Dockerfile`) değiştiren bir push gelince GitHub Actions testleri çalıştırır, `Dockerfile` ile tek imaj derler ve `ghcr.io/burakxrd/halka-dopamin:latest` olarak yayınlar. Sunucudaki watchtower yeni imajı bir dakika içinde çekip konteyneri yeniler. Konteyner her açılışta önce `db:migrate` çalıştırır (şema tekrar çalıştırmaya dayanıklı), sonra sunucuyu başlatır.

## Canlıda test hesabı

Canlı sitede bir değişikliği denemek için ortak bir test hesabı var: `claude-test@halka.test`. Hesap herkes gibi iki adımla girer (şifre + doğrulama uygulaması kodu); 2FA'yı atlayan bir yol yok. Şifre ve uygulama anahtarı `secrets/canli-test-hesabi.json.age` dosyasında, [age](https://age-encryption.org) ile şifreli durur. Dosyayı yalnızca `secrets/alicilar.txt` içindeki anahtarların sahipleri açabilir.

Erişim almak (bir kez):

1. `age` kur (`pacman -S age`, `brew install age`, `apt install age`).
2. Anahtar üret: `age-keygen -o ~/.config/age/halka.key` (bu dosya sende kalır, kimseyle paylaşma).
3. Ekrana yazılan açık anahtarı (`age1...`) Burak'a gönder. Burak onu `secrets/alicilar.txt` dosyasına ekler, `scripts/canli-alicilar.sh` ile dosyayı yeniden şifreler ve PR açar.

Giriş:

```bash
scripts/canli-giris.sh
curl -H "Authorization: Bearer $(cat ~/.cache/halka/canli-token)" https://halka.aegis.net.tr/api/auth/me
```

Betik oturum anahtarını `~/.cache/halka/canli-token` dosyasına yazar (30 gün geçerli) ve şifreyi ya da anahtarı ekrana basmaz. Tarayıcıda denemek için anahtarı sitede `localStorage` içindeki `halka.token` değerine koy. Aynı 30 saniye içinde ikinci girişte betik bir sonraki kodu bekler.

Kurallar: Hesapla yalnızca kendi verisini oluşturup sil; başkalarının grubuna katılma, kimseye dürtme ya da davet gönderme. Hesabın şifresini, 2FA'sını ya da e-postasını değiştirme. Ekip ayrılırsa ya da bir anahtar sızarsa Burak hesabı yeniden kurar ve dosyayı yeniden şifreler.

## Telefon uygulamaları (Capacitor)

```bash
# web/.env.production içine: VITE_API_URL="https://api.senin-adresin.com"  (HTTPS şart)
npm run cap:sync --prefix web     # derler ve android/ios projelerine kopyalar
npx cap open android --prefix web # Android Studio
npx cap open ios --prefix web     # Xcode (macOS)
```

Sunucu, Capacitor kökenlerine (`https://localhost`, `capacitor://localhost`) CORS izni verir.

**Ekran Süresi**
- Android: `ScreenTimePlugin.java` UsageStatsManager'ı kullanır. Kullanıcı izni Ayarlar > Kullanım erişimi'nden verir.
- iPhone: `ScreenTimePlugin.swift` FamilyControls ve DeviceActivity'yi kullanır (iOS 16+). Apple ham süreleri uygulamaya vermez. Süreler yalnızca bir **Device Activity Report** uzantısının çizdiği görünümde gösterilebilir. Bu uzantının kodu `web/ios/App/HalkaReport/` klasöründe hazır, ama Xcode hedefi olarak bir kez elle eklenmesi gerekir:
  1. Xcode → File → New → Target → **Device Activity Report Extension**, adı `HalkaReport`.
  2. Xcode'un oluşturduğu örnek dosyaları sil. `HalkaReport/` klasöründeki `HalkaReport.swift`, `Info.plist` ve `HalkaReport.entitlements` dosyalarını hedefe ekle.
  3. `App/ReportContext.swift` dosyasının Target Membership ayarında **HalkaReport** kutusunu da işaretle.
  4. İki hedefte de Signing & Capabilities → **Family Controls** ekle. App Store dağıtımı için Apple'dan Family Controls (Distribution) izni istenmeli.

## Katmanlar (server/src)

| Katman | Görevi |
|---|---|
| `domain/` | Varlıklar ve kurallar (User, Habit, Circle, Craving, FocusSession, Prefs, tarih hesapları). Hiçbir şeye bağımlı değil. |
| `application/` | Use-case'ler (auth, habits, progress, circle, cravings, focus, profile) ve `ports.js` sözleşmeleri |
| `infrastructure/` | Postgres repo'ları, bcrypt, JWT, e-posta, config, şema |
| `presentation/http/` | Express rotaları, auth middleware, hız sınırlama, hata eşleme |
| `main.js` | Composition root: her şeyi birbirine bağlar |

## API

Tüm uçlar `/api` altındadır. `auth` dışındaki her uç `Authorization: Bearer <token>` ister.

| Alan | Uçlar |
|---|---|
| Sağlık | `GET /health` (`?db=1` veritabanını da dener) |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Bugün | `GET /habits/today?day=`, `PUT /habits/:id/log` |
| Alışkanlıklar | `GET/POST /habits`, `POST /habits/bulk`, `GET /habits/archived`, `GET/PUT/DELETE /habits/:id`, `POST /habits/:id/archive`, `POST /habits/:id/restore`, `GET/POST /categories` |
| Gün ve seri | `GET /days/week`, `PUT /days/close`, `GET /streak`, `POST /streak/repair`, `PUT /streak/reason` |
| Tercihler | `GET/PATCH /prefs` |
| Gelişim | `GET /progress?period=week\|month\|year`, `GET /progress/chain` |
| Canım çekiyor | `GET /cravings/summary`, `POST /cravings`, `PUT /cravings/note` |
| Odak | `GET /focus/summary`, `POST /focus`, `PATCH /focus/:id` |
| Arkadaş grupları (`circleId` ile hangi grup; verilmezse en eskisi) | `GET /circle/groups`, `GET/POST/PATCH /circle`, `POST /circle/invites`, `GET /circle/invites/:code`, `POST /circle/join`, `GET /circle/news`, `POST /circle/poke`, `GET/DELETE /circle/pokes`, `DELETE /circle/pokes/:id`, `POST /circle/pokes/seen`, `POST /circle/support`, `POST /circle/mark`, `PATCH/DELETE /circle/me` |
| Bildirim | `GET /push/key`, `POST /push/subscribe`, `POST /push/unsubscribe` (Web Push; .env içinde VAPID_* gerekir. iPhone'da yalnızca Ana Ekrana eklenen uygulamada çalışır) |
| Oyunlar | `GET/POST /games`, `GET /games/:id`, `POST /games/:id/move`, `POST /games/:id/resign` |
| Profil | `GET /profile/summary`, `PATCH /profile`, `POST /profile/password`, `GET /profile/export`, `DELETE /profile` |

Giriş, kayıt, şifre sıfırlama, şifre değiştirme, hesap silme ve davet kodu uçlarının her biri IP başına 15 dakikada 200 istekle sınırlıdır (okul Wi-Fi'ında çok kişi aynı IP'den çıkar). Tek hesaba tahmini ayrı sayaçlar durdurur: aynı e-postaya 15 dakikada 10 şifre denemesi, e-posta kodunda 5, doğrulama uygulamasında 10 yanlış.
