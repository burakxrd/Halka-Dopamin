import { DomainError } from '../../domain/errors.js';

const STATUS = { VALIDATION: 400, UNAUTHORIZED: 401, CONFLICT: 409 };

// Express 5 async hatalari otomatik buraya iletir.
export const errorHandler = (err, _req, res, _next) => {
  if (err instanceof DomainError) {
    return res.status(STATUS[err.code] ?? 400).json({ error: err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Geçersiz istek.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Bir şeyler ters gitti. Biraz sonra tekrar dene.' });
};
