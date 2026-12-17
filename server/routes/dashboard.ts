import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import { getDashboardSummary } from '../services/analyticsService.js';

const router = Router();
router.use(requireAuth);

router.get('/summary', async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query as Record<string, string | undefined>;
    let days: number | undefined;
    if (range === '7d') days = 7;
    else if (range === '30d') days = 30;
    else if (range === '90d') days = 90;

    const db = await getDb();
    const summary = await getDashboardSummary(db, req.auth!.shopId, {
      days,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    });

    res.json(summary);
  } catch (err) {
    next(err);
  }
});

export default router;
