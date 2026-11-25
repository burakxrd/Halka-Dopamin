import { Router } from 'express';

// Tum rotalar oturum ister (app.js'te requireAuth ile baglanir)
export const makeCravingRoutes = ({ useCases }) => {
  const r = Router();

  r.get('/summary', async (req, res) => res.json(await useCases.getCravingSummary(req.userId)));
  r.post('/', async (req, res) => {
    await useCases.logCraving(req.userId, req.body);
    res.status(201).json({ ok: true });
  });
  r.put('/note', async (req, res) => res.json(await useCases.saveCravingNote(req.userId, req.body)));

  return r;
};
