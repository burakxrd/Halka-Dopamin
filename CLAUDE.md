# Halka

Proje yapısı, komutlar ve API için `README.md`'ye bak.

## Çalışma günlüğü (zorunlu)

Herkesin kendi çalışma günü var. Günleri ve kimin ne zaman çalıştığını `WORKLOG.md` dosyasında bulursun.

- Bir işi bitirdiğinde `WORKLOG.md` dosyasına o günün tarihi, günü ve adınla kısa bir özet ekle. Yeni kayıt en üste, `---` çizgisinin hemen altına gelir.
- Özet herkesin anlayacağı dilde olsun ve 1–5 maddeyi geçmesin. Ne değişti, kullanıcı ne görecek, bunları yaz. Dosya adı ya da kod ayrıntısı yazma.
- Yarım kalan bir iş varsa `Yarım kalan:` maddesiyle belirt.
- Claude ile çalışıyorsan, iş bitince günlük kaydını Claude yazar ve aynı commit'e ekler.

## Canlıya alma

- `main`'e yapılan her push GitHub Actions'ı başlatır. Önce test, lint ve build çalışır. Hepsi geçerse imaj `ghcr.io/joygun-arch/halka-dopamin:latest` olarak yayınlanır. Sunucudaki Watchtower bu imajı en geç bir dakika içinde alır ve halka.aegis.net.tr'yi yeniler.
- CI sadece sitede çalışan kod değiştiğinde başlar: `server/`, `web/` (`android` ve `ios` hariç), `Dockerfile` ve paket dosyaları. Sadece günlük, README ya da CLAUDE.md değişirse CI başlamaz ve site yenilenmez. Bir işi birkaç küçük commit'le yapıyorsan ara commit'lerin mesajına `[skip ci]` ekle, son commit'te ekleme. Böylece site iş bittiğinde bir kez güncellenir.
- Kırık kodu `main`'e gönderme. Göndermeden önce `npm run check` çalıştır.
- Veritabanı şeması her açılışta `server/src/infrastructure/db/schema.sql` dosyasından güncellenir. Şema değişiklikleri tekrar çalıştırıldığında sorun çıkarmamalı, bu yüzden `IF NOT EXISTS` gibi koruyucu ifadeler kullan.
