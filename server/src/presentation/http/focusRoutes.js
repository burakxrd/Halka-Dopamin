import { Router } from 'express';

// Tum rotalar oturum ister (app.js'te requireAuth ile baglanir)
export const makeFocusRoutes = ({ useCases }) => {
  const r = Router();

  r.get('/summary', async (req, res) => res.json(await useCases.getFocusSummary(req.userId)));
  r.post('/', async (req, res) => res.status(201).json(await useCases.logFocusSession(req.userId, req.body)));
  r.patch('/:id', async (req, res) => {
    await useCases.setFocusTaskDone(req.userId, req.params.id, req.body);
    res.json({ ok: true });
  });

  return r;
};
