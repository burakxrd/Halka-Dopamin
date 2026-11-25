import express from 'express';
import { makeAuthRoutes } from './authRoutes.js';
import { makeCravingRoutes } from './cravingRoutes.js';
import { makeFocusRoutes } from './focusRoutes.js';
import { makeHabitRoutes } from './habitRoutes.js';
import { makeProgressRoutes } from './progressRoutes.js';
import { makeProfileRoutes } from './profileRoutes.js';
import { makeCircleRoutes } from './circleRoutes.js';
import { makeRequireAuth } from './requireAuth.js';
import { errorHandler } from './errorHandler.js';

export const createApp = ({ useCases, tokens, appleConfig = {} }) => {
  const app = express();
  app.use(express.json({ limit: '20kb' }));

  // Android/iPhone uygulamasi (Capacitor) web gorunumunden istek atar; yalnizca bu kokenlere izin verilir
  const NATIVE_ORIGINS = ['https://localhost', 'capacitor://localhost'];
  app.use('/api', (req, res, next) => {
    if (!NATIVE_ORIGINS.includes(req.headers.origin)) return next();
    res.set({
      'Access-Control-Allow-Origin': req.headers.origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
      Vary: 'Origin',
    });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  const requireAuth = makeRequireAuth(tokens);
  app.use('/api/auth', makeAuthRoutes({ useCases, requireAuth, appleConfig }));
  app.use('/api/cravings', requireAuth, makeCravingRoutes({ useCases }));
  app.use('/api/focus', requireAuth, makeFocusRoutes({ useCases }));
  app.use('/api/circle', requireAuth, makeCircleRoutes({ circle: useCases.circle }));
  app.use('/api/profile', requireAuth, makeProfileRoutes({ profile: useCases.profile }));
  app.use('/api/progress', requireAuth, makeProgressRoutes({ progress: useCases.progress }));
  app.use('/api', requireAuth, makeHabitRoutes({ habits: useCases.habits }));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Bulunamadı.' }));

  app.use(errorHandler);
  return app;
};
