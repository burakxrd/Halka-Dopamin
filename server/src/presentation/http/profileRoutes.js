import { Router } from 'express';

// Profil: ozet, ad, sifre, veri indirme, hesap silme (oturum ister)
export const makeProfileRoutes = ({ profile }) => {
  const r = Router();
  r.get('/summary', async (req, res) => res.json(await profile.summary(req.userId)));
  r.patch('/', async (req, res) => res.json({ user: await profile.rename(req.userId, req.body) }));
  r.post('/password', async (req, res) => {
    await profile.changePassword(req.userId, req.body);
    res.json({ ok: true });
  });
  r.get('/export', async (req, res) => {
    res.setHeader('Content-Disposition', 'attachment; filename="halka-verilerim.json"');
    res.json(await profile.exportData(req.userId));
  });
  r.delete('/', async (req, res) => {
    await profile.deleteAccount(req.userId, req.body);
    res.json({ ok: true });
  });
  return r;
};
