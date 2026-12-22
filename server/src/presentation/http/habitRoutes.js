import { Router } from 'express';

// Aliskanliklar, kategoriler, gunler, seri ve tercihler. Tum rotalar oturum ister.
export const makeHabitRoutes = ({ habits, limits }) => {
  const r = Router();
  const ok = (res) => res.json({ ok: true });

  // Bugun
  r.get('/habits/today', async (req, res) => res.json(await habits.today(req.userId, req.query.day)));
  r.put('/habits/:id/log', limits.habitLog, async (req, res) => res.json(await habits.setLog(req.userId, req.params.id, req.body)));

  // Yonetim
  r.get('/habits', async (req, res) => res.json(await habits.list(req.userId)));
  r.get('/habits/archived', async (req, res) => res.json(await habits.archived(req.userId)));
  r.post('/habits', limits.habitWrite, async (req, res) => res.status(201).json(await habits.create(req.userId, req.body)));
  r.post('/habits/bulk', limits.habitWrite, async (req, res) => res.status(201).json(await habits.createMany(req.userId, req.body)));
  r.post('/habits/bulk-delete', limits.habitWrite, async (req, res) => res.json(await habits.removeMany(req.userId, req.body)));
  r.put('/habits/order', limits.habitWrite, async (req, res) => ok(res, await habits.reorder(req.userId, req.body))); // '/:id'den once
  r.get('/habits/reminders', async (req, res) => res.json({ items: await habits.reminders(req.userId) })); // '/:id'den once
  r.get('/habits/:id', async (req, res) => res.json(await habits.detail(req.userId, req.params.id, req.query.month)));
  r.put('/habits/:id', limits.habitWrite, async (req, res) => ok(res, await habits.update(req.userId, req.params.id, req.body)));
  r.post('/habits/:id/archive', limits.habitWrite, async (req, res) => ok(res, await habits.archive(req.userId, req.params.id)));
  r.post('/habits/:id/restore', limits.habitWrite, async (req, res) => ok(res, await habits.restore(req.userId, req.params.id)));
  r.delete('/habits/:id', limits.habitWrite, async (req, res) => ok(res, await habits.remove(req.userId, req.params.id)));

  r.get('/categories', async (req, res) => res.json(await habits.categories(req.userId)));
  r.post('/categories', limits.habitWrite, async (req, res) => res.status(201).json(await habits.createCategory(req.userId, req.body)));
  r.delete('/categories/:id', limits.habitWrite, async (req, res) => ok(res, await habits.removeCategory(req.userId, req.params.id)));

  // Gunler ve seri
  r.get('/days/week', async (req, res) => res.json(await habits.week(req.userId)));
  r.put('/days/close', limits.habitWrite, async (req, res) => ok(res, await habits.closeDay(req.userId, req.body)));
  r.put('/days/off', limits.habitWrite, async (req, res) => ok(res, await habits.setDaysOff(req.userId, req.body)));
  r.put('/days/promise', limits.habitWrite, async (req, res) => ok(res, await habits.setPromiseDone(req.userId, req.body)));
  r.get('/streak', async (req, res) => res.json(await habits.streakStatus(req.userId)));
  r.post('/streak/repair', limits.habitWrite, async (req, res) => res.json(await habits.repairYesterday(req.userId)));
  r.put('/streak/reason', limits.habitWrite, async (req, res) => ok(res, await habits.setMissReason(req.userId, req.body)));

  // Tercihler
  r.get('/prefs', async (req, res) => res.json(await habits.getPrefs(req.userId)));
  r.patch('/prefs', limits.habitWrite, async (req, res) => res.json(await habits.updatePrefs(req.userId, req.body)));

  return r;
};
