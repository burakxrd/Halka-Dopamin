import { Router } from 'express';

// Siniflar (oturum ister). Dersler ve odevler /circle/activities uclarini kullanir (classId ile).
export const makeClassRoutes = ({ classes, limit, limits }) => {
  const r = Router();
  const ok = (res) => res.json({ ok: true });

  r.get('/', async (req, res) => res.json(await classes.list(req.userId)));
  r.post('/', limits.circleWrite, async (req, res) => res.status(201).json(await classes.create(req.userId, req.body)));
  // Kod tahmini olmasin: IP ve kullanici basina sinir
  r.post('/join', limit, limits.inviteTry, async (req, res) => res.json(await classes.join(req.userId, req.body)));
  r.get('/:id', async (req, res) => res.json(await classes.get(req.userId, req.params.id)));
  r.post('/:id/code', limits.circleWrite, async (req, res) => res.json(await classes.renewCode(req.userId, req.params.id)));
  r.delete('/:id/students/:uid', limits.circleWrite, async (req, res) => ok(res, await classes.removeStudent(req.userId, req.params.id, req.params.uid)));
  r.delete('/:id/me', limits.circleWrite, async (req, res) => ok(res, await classes.leave(req.userId, req.params.id)));
  r.delete('/:id', limits.circleWrite, async (req, res) => ok(res, await classes.remove(req.userId, req.params.id)));

  return r;
};
