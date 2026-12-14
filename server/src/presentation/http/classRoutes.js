import { Router } from 'express';

// Gruplar (oturum ister). Projeler ve gorevler /circle/activities uclarini kullanir (classId ile).
export const makeClassRoutes = ({ classes, limit, limits }) => {
  const r = Router();
  const ok = (res) => res.json({ ok: true });

  r.get('/', async (req, res) => res.json(await classes.list(req.userId)));
  r.post('/', limits.circleWrite, async (req, res) => res.status(201).json(await classes.create(req.userId, req.body)));
  // Kod tahmini olmasin: IP ve kullanici basina sinir
  r.post('/join', limit, limits.inviteTry, async (req, res) => res.json(await classes.join(req.userId, req.body)));
  r.get('/:id', async (req, res) => res.json(await classes.get(req.userId, req.params.id)));
  r.patch('/:id', limits.circleWrite, async (req, res) => ok(res, await classes.update(req.userId, req.params.id, req.body)));
  r.put('/:id/members/:uid/role', limits.circleWrite, async (req, res) =>
    ok(res, await classes.setRole(req.userId, req.params.id, req.params.uid, req.body)),
  );
  r.post('/:id/code', limits.circleWrite, async (req, res) => res.json(await classes.renewCode(req.userId, req.params.id)));
  // Yol adi eski kaldi: uye cikarir (yoneticiyi yalnizca kuran)
  r.delete('/:id/students/:uid', limits.circleWrite, async (req, res) => ok(res, await classes.removeStudent(req.userId, req.params.id, req.params.uid)));
  r.delete('/:id/me', limits.circleWrite, async (req, res) => ok(res, await classes.leave(req.userId, req.params.id)));
  r.delete('/:id', limits.circleWrite, async (req, res) => ok(res, await classes.remove(req.userId, req.params.id)));

  return r;
};
