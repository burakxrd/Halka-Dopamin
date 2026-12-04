import { Router } from 'express';

export const makeAuthRoutes = ({ useCases, requireAuth, appleConfig, limit = (_q, _s, n) => n() }) => {
  const r = Router();

  // Istemcinin Apple penceresini acmasi icin gereken herkese acik ayarlar
  r.get('/apple/config', (_req, res) =>
    res.json(appleConfig.clientId ? { enabled: true, ...appleConfig } : { enabled: false }),
  );
  r.post('/apple', limit, async (req, res) => res.json(await useCases.appleSignIn(req.body)));

  r.post('/register', limit, async (req, res) => res.status(201).json(await useCases.register(req.body)));
  r.post('/login', limit, async (req, res) => res.json(await useCases.login(req.body)));
  r.get('/me', requireAuth, async (req, res) => res.json({ user: await useCases.getCurrentUser(req.userId) }));

  r.post('/forgot-password', limit, async (req, res) => {
    await useCases.requestPasswordReset(req.body);
    res.json({ ok: true });
  });
  r.post('/reset-password', limit, async (req, res) => {
    await useCases.resetPassword(req.body);
    res.json({ ok: true });
  });

  return r;
};
