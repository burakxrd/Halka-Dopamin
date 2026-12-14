import { Router } from 'express';

// Ek paketler (oturum ister): hesabin paketleri ve lisans koduyla paket acma
export const makePackageRoutes = ({ packages, limit, limits }) => {
  const r = Router();
  r.get('/', async (req, res) => res.json(await packages.status(req.userId)));
  // Kod tahmini olmasin: IP ve kullanici basina sinir
  r.post('/redeem', limit, limits.licenseTry, async (req, res) => res.json(await packages.redeem(req.userId, req.body)));
  return r;
};
