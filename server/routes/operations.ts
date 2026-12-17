import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import { getOperationsIntelligence } from '../services/analyticsService.js';

const router = Router();
router.use(requireAuth);

router.get('/intelligence', async (req, res, next) => {
  try {
    const db = await getDb();
    const report = await getOperationsIntelligence(db, req.auth!.shopId);
    res.json(report);
  } catch (err) {
    next(err);
  }
});

export default router;
