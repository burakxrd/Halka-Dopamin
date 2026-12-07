import { Router } from 'express';

// Profil: ozet, ad, sifre, veri indirme, hesap silme (oturum ister)
export const makeProfileRoutes = ({ profile, limit = (_q, _s, n) => n(), limits }) => {
  const r = Router();
  r.get('/summary', async (req, res) => res.json(await profile.summary(req.userId)));
  r.patch('/', limits.profileEdit, async (req, res) => res.json({ user: await profile.rename(req.userId, req.body) }));
  r.put('/avatar', limits.profileEdit, async (req, res) => res.json({ user: await profile.setAvatar(req.userId, req.body) }));
  // Yalnizca Apple ile acilan hesap: silme ya da ilk sifre icin e-postaya onay kodu
  r.post('/code', limit, async (req, res) => {
    await profile.sendCode(req.userId, req.body);
    res.json({ ok: true });
  });
  r.post('/password', limit, limits.passwordConfirm, async (req, res) => {
    // Yeni oturum anahtari doner: diger cihazlar cikis yapar, bu cihaz devam eder
    const { token } = await profile.changePassword(req.userId, req.body);
    res.json({ ok: true, token });
  });
  r.get('/export', limits.export, async (req, res) => {
    res.setHeader('Content-Disposition', 'attachment; filename="halka-verilerim.json"');
    res.json(await profile.exportData(req.userId));
  });
  r.delete('/', limit, limits.passwordConfirm, async (req, res) => {
    await profile.deleteAccount(req.userId, req.body);
    res.json({ ok: true });
  });
  return r;
};
