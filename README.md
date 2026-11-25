# halka

```
server/   Node + Express API (Clean Architecture) → Supabase Postgres
web/      React + Vite arayüzü (port 8080, /api isteklerini 3000'e yönlendirir)
.env      Tüm ayarlar (git'e girmez)
```

## Çalıştırma

```bash
npm run install:all   # bağımlılıklar
npm run db:migrate    # users + password_resets tablolarını oluşturur (bir kez)
npm run dev:server    # http://localhost:3000
npm run dev:web       # http://localhost:8080  (ayrı terminalde)
```

SMTP ayarları `.env` içinde boşsa şifre sıfırlama bağlantısı sunucu konsoluna yazılır.

## Katmanlar (server/src)

| Katman | Görevi |
|---|---|
| `domain/` | Varlıklar ve kurallar (User, doğrulama, hatalar). Hiçbir şeye bağımlı değil. |
| `application/` | Use-case'ler (kayıt, giriş, şifre sıfırlama) ve `ports.js` sözleşmeleri. |
| `infrastructure/` | Postgres repo'ları, bcrypt, JWT, e-posta, config. |
| `presentation/http/` | Express rotaları, auth middleware, hata eşleme. |
| `main.js` | Composition root: hepsini birbirine bağlar. |

API: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
