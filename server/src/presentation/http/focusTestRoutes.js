import { Router } from 'express';

// Haftalik odak testi (oturum ister)
export const makeFocusTestRoutes = ({ useCases, limits }) => {
  const r = Router();
  r.get('/', async (req, res) => res.json(await useCases.focusTest.status(req.userId)));
  r.post('/baseline', limits.focusTestWrite, async (req, res) => res.status(201).json(await useCases.focusTest.submitBaseline(req.userId, req.body)));
  r.post('/', limits.focusTestWrite, async (req, res) => res.status(201).json(await useCases.focusTest.submit(req.userId, req.body)));
  return r;
};
