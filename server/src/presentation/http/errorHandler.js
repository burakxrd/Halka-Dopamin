import { DomainError } from '../../domain/errors.js';

const STATUS = { VALIDATION: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, TOO_MANY: 429 };

// Postgres hata kodlari: kullanicinin gonderdigi bozuk veri ya da es zamanli istek; sunucu hatasi degil
const PG_STATUS = {
  '23505': [409, 'Bu kayıt zaten var.'], // unique ihlali (or. ayni anda iki kayit istegi)
  '22P02': [400, 'Geçersiz istek.'], // gecersiz uuid / sayi
  '22007': [400, 'Geçersiz tarih.'],
  '22008': [400, 'Geçersiz tarih.'],
};

// Express 5 async hatalari otomatik buraya iletir.
export const errorHandler = (err, req, res, _next) => {
  if (err instanceof DomainError) {
    return res.status(STATUS[err.code] ?? 400).json({ error: err.message });
  }
  if (err.type === 'entity.too.large' && /\/files$/.test(req.path)) {
    return res.status(413).json({ error: 'Dosya en fazla 10 MB olabilir.' });
  }
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ error: 'Geçersiz istek.' });
  }
  // Token gecerli ama hesap silinmis: kayit, olmayan kullaniciya baglanamaz
  if (err.code === '23503' && err.constraint?.endsWith('_user_id_fkey')) {
    return res.status(401).json({ error: 'Oturum geçersiz.' });
  }
  const pg = PG_STATUS[err.code];
  if (pg) return res.status(pg[0]).json({ error: pg[1] });
  console.error(err);
  res.status(500).json({ error: 'Bir şeyler ters gitti. Biraz sonra tekrar dene.' });
};
