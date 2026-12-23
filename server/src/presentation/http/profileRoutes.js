import { Router } from 'express';

// Profil: ozet, ad, sifre, veri indirme, hesap silme (oturum ister)
export const makeProfileRoutes = ({ profile, twoFactor, limit = (_q, _s, n) => n(), limits }) => {
  const r = Router();
  r.get('/summary', async (req, res) => res.json(await profile.summary(req.userId)));
  r.patch('/', limits.profileEdit, async (req, res) => res.json({ user: await profile.rename(req.userId, req.body) }));
  r.put('/avatar', limits.profileEdit, async (req, res) => res.json({ user: await profile.setAvatar(req.userId, req.body) }));
  // Yalnizca Apple ile acilan hesap: silme ya da ilk sifre icin e-postaya onay kodu
  r.post('/code', limit, async (req, res) => {
    await profile.sendCode(req.userId, req.body);
    res.json({ ok: true });
  });
  // E-posta degisikligi: once kimlik + yeni adrese kod, sonra kodla onay. Ayni adrese ayrica IP'den bagimsiz sinir.
  r.post('/email', limit, limits.passwordConfirm, limits.emailTarget, async (req, res) => {
    await profile.startEmailChange(req.userId, req.body);
    res.json({ ok: true });
  });
  r.post('/email/confirm', limit, limits.passwordConfirm, async (req, res) => {
    // Yeni oturum anahtari doner: diger cihazlar cikis yapar, bu cihaz devam eder
    const { user, token } = await profile.confirmEmailChange(req.userId, req.body);
    res.json({ user, token });
  });
  r.post('/password', limit, limits.passwordConfirm, async (req, res) => {
    // Yeni oturum anahtari doner: diger cihazlar cikis yapar, bu cihaz devam eder
    const { token } = await profile.changePassword(req.userId, req.body);
    res.json({ ok: true, token });
  });
  // Dogrulama uygulamasi (iki adimli giris). Baglamak mevcut sifreyi ister. Kaldirmak e-postaya gelen kodla (amac totp-off) onaylanir.
  if (twoFactor) {
    r.get('/2fa', async (req, res) => res.json(await twoFactor.status(req.userId)));
    r.post('/2fa/totp', limit, limits.passwordConfirm, async (req, res) => res.json(await twoFactor.startTotp(req.userId, req.body)));
    r.post('/2fa/totp/confirm', limits.twoFactor, async (req, res) => res.json(await twoFactor.confirmTotp(req.userId, req.body)));
    r.delete('/2fa/totp', limit, limits.twoFactor, async (req, res) => res.json(await twoFactor.removeTotp(req.userId, req.body)));
  }
  r.get('/export', limits.export, async (req, res) => {
    res.setHeader('Content-Disposition', 'attachment; filename="halka-verilerim.json"');
    res.json(await profile.exportData(req.userId));
  });
  r.post('/reset', limit, limits.passwordConfirm, async (req, res) => {
    await profile.resetData(req.userId, req.body);
    res.json({ ok: true });
  });
  r.delete('/', limit, limits.passwordConfirm, async (req, res) => {
    await profile.deleteAccount(req.userId, req.body);
    res.json({ ok: true });
  });
  return r;
};
