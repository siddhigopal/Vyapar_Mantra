import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import { env } from '../config/env.js';
import { getTotalExpenses } from '../services/analyticsService.js';

const router = Router();
router.use(requireAuth);

const VALID_CATEGORIES = [
  'Rent',
  'Electricity',
  'Transportation',
  'Salary',
  'Stock Purchase',
  'Maintenance',
  'Other',
];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const dir = path.join(env.UPLOAD_DIR, 'receipts');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.bin';
    cb(null, `${Date.now()}-${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024 },
});

router.get('/', async (req, res, next) => {
  try {
    const { category, startDate, endDate } = req.query as Record<string, string | undefined>;
    const db = await getDb();

    const clauses = ['shop_id = ?'];
    const params: Array<string> = [req.auth!.shopId];

    if (category) {
      clauses.push('category = ?');
      params.push(category);
    }
    if (startDate) {
      clauses.push('expense_date >= ?');
      params.push(startDate.slice(0, 10));
    }
    if (endDate) {
      clauses.push('expense_date <= ?');
      params.push(endDate.slice(0, 10));
    }

    const expenses = await db.all(
      `SELECT * FROM expenses WHERE ${clauses.join(' AND ')} ORDER BY expense_date DESC, created_at DESC`,
      params
    );

    const summary = await getTotalExpenses(db, req.auth!.shopId, { startDate, endDate, category });

    const monthlyRaw = await db.all<{ month: string; total: number }>(
      `SELECT substr(expense_date, 1, 7) as month, COALESCE(SUM(amount), 0) as total
       FROM expenses WHERE shop_id = ? GROUP BY substr(expense_date, 1, 7) ORDER BY month ASC`,
      [req.auth!.shopId]
    );

    res.json({
      expenses,
      summary,
      monthly: monthlyRaw.map((m) => ({ month: m.month, total: Number(m.total || 0) })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', upload.single('receipt'), async (req, res, next) => {
  try {
    const { category, amount, expenseDate, paymentMethod, description } = req.body || {};

    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: `Category must be one of: ${VALID_CATEGORIES.join(', ')}` });
      return;
    }

    const numAmount = Number(amount);
    if (Number.isNaN(numAmount) || numAmount < 0) {
      res.status(400).json({ error: 'Amount must be a non-negative number.' });
      return;
    }

    const dateStr = expenseDate ? String(expenseDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
    const receiptPath = req.file ? path.relative(env.UPLOAD_DIR, req.file.path).replace(/\\/g, '/') : null;

    const db = await getDb();
    const id = uuidv4();
    await db.run(
      `INSERT INTO expenses (id, shop_id, category, amount, expense_date, payment_method, description, receipt_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.auth!.shopId,
        category,
        numAmount,
        dateStr,
        paymentMethod || 'Cash',
        description !== undefined ? String(description).trim() : '',
        receiptPath,
      ]
    );

    const expense = await db.get('SELECT * FROM expenses WHERE id = ?', [id]);
    res.status(201).json({ expense });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', upload.single('receipt'), async (req, res, next) => {
  try {
    const { category, amount, expenseDate, paymentMethod, description } = req.body || {};
    const expenseId = String(req.params.id);
    const db = await getDb();
    const existing = await db.get<Record<string, any>>(
      'SELECT * FROM expenses WHERE id = ? AND shop_id = ?',
      [expenseId, req.auth!.shopId]
    );

    if (!existing) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }

    if (category !== undefined && !VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Invalid expense category.' });
      return;
    }
    if (amount !== undefined && (Number.isNaN(Number(amount)) || Number(amount) < 0)) {
      res.status(400).json({ error: 'Amount must be non-negative.' });
      return;
    }

    const receiptPath = req.file
      ? path.relative(env.UPLOAD_DIR, req.file.path).replace(/\\/g, '/')
      : existing.receipt_path;

    await db.run(
      `UPDATE expenses SET
         category = COALESCE(?, category),
         amount = COALESCE(?, amount),
         expense_date = COALESCE(?, expense_date),
         payment_method = COALESCE(?, payment_method),
         description = COALESCE(?, description),
         receipt_path = ?,
         updated_at = datetime('now')
       WHERE id = ? AND shop_id = ?`,
      [
        category || null,
        amount !== undefined ? Number(amount) : null,
        expenseDate ? String(expenseDate).slice(0, 10) : null,
        paymentMethod || null,
        description !== undefined ? String(description).trim() : null,
        receiptPath,
        expenseId,
        req.auth!.shopId,
      ]
    );

    const updated = await db.get('SELECT * FROM expenses WHERE id = ?', [expenseId]);
    res.json({ expense: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const result = await db.run('DELETE FROM expenses WHERE id = ? AND shop_id = ?', [
      String(req.params.id),
      req.auth!.shopId,
    ]);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/receipt', async (req, res, next) => {
  try {
    const db = await getDb();
    const exp = await db.get<{ receipt_path: string | null }>(
      'SELECT receipt_path FROM expenses WHERE id = ? AND shop_id = ?',
      [String(req.params.id), req.auth!.shopId]
    );

    if (!exp || !exp.receipt_path) {
      res.status(404).json({ error: 'Receipt not found.' });
      return;
    }

    const fullPath = path.resolve(env.UPLOAD_DIR, exp.receipt_path);
    if (!fullPath.startsWith(env.UPLOAD_DIR) || !fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Receipt file missing on disk.' });
      return;
    }
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
});

export default router;
