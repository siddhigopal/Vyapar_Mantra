import { Router } from 'express';
import multer from 'multer';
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

const upload = multer({
  storage: multer.memoryStorage(),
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
    const db = await getDb();
    const id = uuidv4();
    let receiptRef: string | null = null;

    if (req.file) {
      const fileId = uuidv4();
      await db.run(
        `INSERT INTO uploaded_files (id, shop_id, file_name, mime_type, data_base64)
         VALUES (?, ?, ?, ?, ?)`,
        [fileId, req.auth!.shopId, req.file.originalname, req.file.mimetype, req.file.buffer.toString('base64')]
      );
      receiptRef = `dbfile:${fileId}`;
    }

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
        receiptRef,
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

    let receiptRef = existing.receipt_path;
    if (req.file) {
      const fileId = uuidv4();
      await db.run(
        `INSERT INTO uploaded_files (id, shop_id, file_name, mime_type, data_base64)
         VALUES (?, ?, ?, ?, ?)`,
        [fileId, req.auth!.shopId, req.file.originalname, req.file.mimetype, req.file.buffer.toString('base64')]
      );
      receiptRef = `dbfile:${fileId}`;
    }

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
        receiptRef,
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

    if (exp.receipt_path.startsWith('dbfile:')) {
      const fileId = exp.receipt_path.slice('dbfile:'.length);
      const fileRow = await db.get<{ mime_type: string; data_base64: string; file_name: string }>(
        'SELECT mime_type, data_base64, file_name FROM uploaded_files WHERE id = ? AND shop_id = ?',
        [fileId, req.auth!.shopId]
      );
      if (!fileRow) {
        res.status(404).json({ error: 'Receipt file not found in database.' });
        return;
      }
      res.type(fileRow.mime_type);
      res.send(Buffer.from(fileRow.data_base64, 'base64'));
      return;
    }

    res.status(404).json({ error: 'Legacy receipt path unavailable.' });
  } catch (err) {
    next(err);
  }
});

export default router;
