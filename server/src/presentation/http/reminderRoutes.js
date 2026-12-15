import { Router } from 'express';

// Tum rotalar oturum ister (app.js'te requireAuth ile baglanir)
export const makeReminderRoutes = ({ reminders, limits }) => {
  const r = Router();
  r.get('/', async (req, res) => res.json(await reminders.list(req.userId)));
  r.post('/', limits.reminderWrite, async (req, res) => res.status(201).json(await reminders.create(req.userId, req.body)));
  r.patch('/:id', limits.reminderWrite, async (req, res) => {
    await reminders.update(req.userId, req.params.id, req.body);
    res.json({ ok: true });
  });
  r.post('/:id/seen', limits.reminderWrite, async (req, res) => {
    await reminders.markSeen(req.userId, req.params.id, req.body);
    res.json({ ok: true });
  });
  r.delete('/:id', limits.reminderWrite, async (req, res) => {
    await reminders.remove(req.userId, req.params.id);
    res.json({ ok: true });
  });
  return r;
};
