import { Router } from 'express';

// Sikayet ve engelleme (oturum ister)
export const makeSafetyRoutes = ({ safety, limits }) => {
  const r = Router();
  r.post('/complaints', limits.complaint, async (req, res) => {
    await safety.complain(req.userId, req.body);
    res.status(201).json({ ok: true });
  });
  r.get('/blocks', async (req, res) => res.json(await safety.blocked(req.userId)));
  r.put('/blocks/:uid', limits.blockWrite, async (req, res) => {
    await safety.block(req.userId, req.params.uid);
    res.json({ ok: true });
  });
  r.delete('/blocks/:uid', limits.blockWrite, async (req, res) => {
    await safety.unblock(req.userId, req.params.uid);
    res.json({ ok: true });
  });
  return r;
};
