import { Router } from 'express';

// Gelisim ekrani: ?period=week|month|year (oturum ister)
export const makeProgressRoutes = ({ progress }) => {
  const r = Router();
  r.get('/', async (req, res) => res.json(await progress.progress(req.userId, req.query.period)));
  r.get('/chain', async (req, res) => res.json(await progress.chain(req.userId)));
  return r;
};
