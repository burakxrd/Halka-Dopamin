import { Router } from 'express';

// Aliskanliklar, kategoriler, gunler, seri ve tercihler. Tum rotalar oturum ister.
export const makeHabitRoutes = ({ habits }) => {
  const r = Router();
  const ok = (res) => res.json({ ok: true });

  // Bugun
  r.get('/habits/today', async (req, res) => res.json(await habits.today(req.userId, req.query.day)));
  r.put('/habits/:id/log', async (req, res) => res.json(await habits.setLog(req.userId, req.params.id, req.body)));

  // Yonetim
  r.get('/habits', async (req, res) => res.json(await habits.list(req.userId)));
  r.get('/habits/archived', async (req, res) => res.json(await habits.archived(req.userId)));
  r.post('/habits', async (req, res) => res.status(201).json(await habits.create(req.userId, req.body)));
  r.post('/habits/bulk', async (req, res) => res.status(201).json(await habits.createMany(req.userId, req.body)));
  r.get('/habits/:id', async (req, res) => res.json(await habits.detail(req.userId, req.params.id, req.query.month)));
  r.put('/habits/:id', async (req, res) => ok(res, await habits.update(req.userId, req.params.id, req.body)));
  r.post('/habits/:id/archive', async (req, res) => ok(res, await habits.archive(req.userId, req.params.id)));
  r.post('/habits/:id/restore', async (req, res) => ok(res, await habits.restore(req.userId, req.params.id)));
  r.delete('/habits/:id', async (req, res) => ok(res, await habits.remove(req.userId, req.params.id)));

  r.get('/categories', async (req, res) => res.json(await habits.categories(req.userId)));
  r.post('/categories', async (req, res) => res.status(201).json(await habits.createCategory(req.userId, req.body)));

  // Gunler ve seri
  r.get('/days/week', async (req, res) => res.json(await habits.week(req.userId)));
  r.put('/days/close', async (req, res) => ok(res, await habits.closeDay(req.userId, req.body)));
  r.put('/days/promise', async (req, res) => ok(res, await habits.setPromiseDone(req.userId, req.body)));
  r.get('/streak', async (req, res) => res.json(await habits.streakStatus(req.userId)));
  r.post('/streak/repair', async (req, res) => res.json(await habits.repairYesterday(req.userId)));
  r.put('/streak/reason', async (req, res) => ok(res, await habits.setMissReason(req.userId, req.body)));

  // Tercihler
  r.get('/prefs', async (req, res) => res.json(await habits.getPrefs(req.userId)));
  r.patch('/prefs', async (req, res) => res.json(await habits.updatePrefs(req.userId, req.body)));

  return r;
};
