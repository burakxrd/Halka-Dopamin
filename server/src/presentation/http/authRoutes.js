import { Router } from 'express';
import { DomainError } from '../../domain/errors.js';

export const makeAuthRoutes = ({ useCases, requireAuth, limit = (_q, _s, n) => n(), loginEmail = (_q, _s, n) => n(), logoutLimit = (_q, _s, n) => n() }) => {
  const r = Router();

  // Kayitli e-posta + dogru sifreyle kayit giris gibi kod gonderir: giristeki e-posta sayaci burada da sayar
  r.post('/register', limit, loginEmail, async (req, res) => res.status(201).json(await useCases.register(req.body)));
  // Sifre dogruysa oturum degil ikinci adim bileti doner; oturum /2fa ile acilir
  r.post('/login', limit, loginEmail, async (req, res) => res.json(await useCases.login(req.body)));
  r.post('/2fa', limit, async (req, res) => res.json(await useCases.twoFactor.verify(req.body)));
  r.post('/2fa/email', limit, async (req, res) => {
    await useCases.twoFactor.sendEmail(req.body);
    res.json({ ok: true });
  });
  // Cikis: sunucuda oturum kapanir (oturum surumu artar). Istemci anahtari ayrica kendisi siler.
  r.post('/logout', requireAuth, logoutLimit, async (req, res) => {
    await useCases.logout(req.userId);
    res.sendStatus(204);
  });
  r.get('/me', requireAuth, async (req, res) => res.json({ user: await useCases.getCurrentUser(req.userId) }));

  // Cevap, hesap olsun olmasin hemen ve ayni sekilde doner: sure farkindan hesap varligi anlasilmasin
  r.post('/forgot-password', limit, (req, res) => {
    useCases.requestPasswordReset(req.body).catch((err) => {
      if (!(err instanceof DomainError)) console.error('Sifre sifirlama e-postasi:', err.message); // gecersiz e-posta sessizce gecer
    });
    res.json({ ok: true });
  });
  r.post('/reset-password', limit, async (req, res) => {
    await useCases.resetPassword(req.body);
    res.json({ ok: true });
  });

  return r;
};
