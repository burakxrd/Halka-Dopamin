import { Router } from 'express';

// Tum rotalar oturum ister (app.js'te requireAuth ile baglanir)
export const makePaymentRoutes = ({ payments, limits }) => {
  const r = Router();
  r.get('/', async (req, res) => res.json(await payments.list(req.userId)));
  r.post('/', limits.paymentWrite, async (req, res) => res.status(201).json(await payments.create(req.userId, req.body)));
  r.patch('/:id', limits.paymentWrite, async (req, res) => {
    await payments.update(req.userId, req.params.id, req.body);
    res.json({ ok: true });
  });
  r.post('/:id/paid', limits.paymentWrite, async (req, res) => {
    await payments.pay(req.userId, req.params.id, req.body);
    res.json({ ok: true });
  });
  r.delete('/:id', limits.paymentWrite, async (req, res) => {
    await payments.remove(req.userId, req.params.id);
    res.json({ ok: true });
  });
  return r;
};
