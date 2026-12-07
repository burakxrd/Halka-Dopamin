import { Router } from 'express';

// Arkadasla oynanan oyunlar (oturum ister)
export const makeGameRoutes = ({ games }) => {
  const r = Router();
  r.get('/', async (req, res) => res.json(await games.list(req.userId)));
  r.get('/scores', async (req, res) => res.json(await games.scores(req.userId)));
  r.get('/solo', async (req, res) => res.json(await games.solo(req.userId)));
  r.post('/', async (req, res) => res.status(201).json(await games.create(req.userId, req.body)));
  r.get('/:id', async (req, res) => res.json(await games.get(req.userId, req.params.id)));
  r.post('/:id/move', async (req, res) => res.json(await games.move(req.userId, req.params.id, req.body)));
  r.post('/:id/resign', async (req, res) => res.json(await games.resign(req.userId, req.params.id)));
  return r;
};
