import { Router } from 'express';
import { ValidationError } from '../../domain/errors.js';
import { isAllowedPushEndpoint } from '../../domain/PushEndpoint.js';

// Bildirim aboneligi (oturum ister)
export const makePushRoutes = ({ push, subscriptions, limits }) => {
  const r = Router();
  const valid = (s) =>
    s && isAllowedPushEndpoint(s.endpoint) &&
    typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string';

  r.get('/key', (_req, res) => res.json({ publicKey: push.publicKey }));
  r.post('/subscribe', limits.pushSubscribe, async (req, res) => {
    if (!valid(req.body)) throw ValidationError('Geçersiz bildirim aboneliği.');
    await subscriptions.save(req.userId, req.body);
    res.json({ ok: true });
  });
  r.post('/unsubscribe', async (req, res) => {
    if (typeof req.body.endpoint === 'string') await subscriptions.remove(req.userId, req.body.endpoint);
    res.json({ ok: true });
  });
  return r;
};
