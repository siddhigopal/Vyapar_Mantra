import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import { getOperationsIntelligence } from '../services/analyticsService.js';

const router = Router();
router.use(requireAuth);

router.get('/intelligence', (req, res) => {
  const db = getDb();
  const report = getOperationsIntelligence(db, req.auth!.shopId);
  res.json(report);
});

export default router;
