import { Router } from 'express';

// Kucuk cember (oturum ister)
export const makeCircleRoutes = ({ circle, limit }) => {
  const r = Router();
  const ok = (res) => res.json({ ok: true });

  r.get('/', async (req, res) => res.json(await circle.get(req.userId)));
  r.post('/', async (req, res) => res.status(201).json(await circle.create(req.userId)));
  r.post('/invites', async (req, res) => res.status(201).json(await circle.newInvite(req.userId)));
  r.get('/invites/:code', limit, async (req, res) => res.json(await circle.invitePreview(req.params.code)));
  r.post('/join', limit, async (req, res) => ok(res, await circle.join(req.userId, req.body)));
  r.post('/support', async (req, res) => ok(res, await circle.support(req.userId, req.body)));
  r.get('/news', async (req, res) => res.json(await circle.news(req.userId)));
  r.post('/poke', async (req, res) => ok(res, await circle.poke(req.userId, req.body)));
  r.post('/pokes/seen', async (req, res) => ok(res, await circle.seePokes(req.userId)));
  r.put('/goal', async (req, res) => ok(res, await circle.setGoal(req.userId, req.body)));
  r.post('/mark', async (req, res) => ok(res, await circle.mark(req.userId, req.body)));
  r.patch('/me', async (req, res) => ok(res, await circle.updateMe(req.userId, req.body)));
  r.delete('/me', async (req, res) => ok(res, await circle.leave(req.userId)));

  return r;
};
