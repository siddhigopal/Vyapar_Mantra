import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import { getCustomerCredits } from '../services/analyticsService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { onlyPending, search } = req.query as Record<string, string | undefined>;
    const db = await getDb();
    const data = await getCustomerCredits(db, req.auth!.shopId, onlyPending === 'true');

    let customers = data.customers;
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      customers = customers.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.phone && String(c.phone).toLowerCase().includes(q)) ||
          (c.address && String(c.address).toLowerCase().includes(q))
      );
    }

    res.json({
      totalPendingUdhar: data.totalPendingUdhar,
      pendingCustomersCount: data.pendingCustomersCount,
      totalCustomers: data.totalCustomers,
      customers,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const custId = String(req.params.id);
    const db = await getDb();
    const customer = await db.get('SELECT * FROM customers WHERE id = ? AND shop_id = ?', [
      custId,
      req.auth!.shopId,
    ]);

    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const sales = await db.all('SELECT * FROM sales WHERE customer_id = ? AND shop_id = ? ORDER BY sold_at DESC', [
      custId,
      req.auth!.shopId,
    ]);
    const payments = await db.all(
      'SELECT * FROM customer_payments WHERE customer_id = ? AND shop_id = ? ORDER BY paid_at DESC',
      [custId, req.auth!.shopId]
    );

    res.json({ customer, sales, payments });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, phone, email, address, notes, openingUdhar = 0 } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Customer name is required.' });
      return;
    }
    const udhar = Number(openingUdhar || 0);
    if (Number.isNaN(udhar) || udhar < 0) {
      res.status(400).json({ error: 'Opening Udhar must be non-negative.' });
      return;
    }

    const db = await getDb();
    const id = uuidv4();
    await db.run(
      `INSERT INTO customers (id, shop_id, name, phone, email, address, total_purchases, total_paid, pending_udhar, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        id,
        req.auth!.shopId,
        String(name).trim(),
        phone ? String(phone).trim() : null,
        email ? String(email).trim() : null,
        address ? String(address).trim() : null,
        udhar,
        udhar,
        notes ? String(notes).trim() : null,
      ]
    );

    const customer = await db.get('SELECT * FROM customers WHERE id = ?', [id]);
    res.status(201).json({ customer });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { name, phone, email, address, notes } = req.body || {};
    const custId = String(req.params.id);
    const db = await getDb();
    const existing = await db.get('SELECT id FROM customers WHERE id = ? AND shop_id = ?', [
      custId,
      req.auth!.shopId,
    ]);

    if (!existing) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    await db.run(
      `UPDATE customers SET
         name = COALESCE(?, name),
         phone = COALESCE(?, phone),
         email = COALESCE(?, email),
         address = COALESCE(?, address),
         notes = COALESCE(?, notes),
         updated_at = datetime('now')
       WHERE id = ? AND shop_id = ?`,
      [
        name ? String(name).trim() : null,
        phone !== undefined ? phone || null : null,
        email !== undefined ? email || null : null,
        address !== undefined ? address || null : null,
        notes !== undefined ? notes || null : null,
        custId,
        req.auth!.shopId,
      ]
    );

    const customer = await db.get('SELECT * FROM customers WHERE id = ?', [custId]);
    res.json({ customer });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/payments', async (req, res, next) => {
  try {
    const { amount, paymentMethod = 'Cash', referenceNote } = req.body || {};
    const numAmount = Number(amount);
    if (Number.isNaN(numAmount) || numAmount <= 0) {
      res.status(400).json({ error: 'Payment amount must be greater than zero.' });
      return;
    }

    const custId = String(req.params.id);
    const db = await getDb();
    const shopId = req.auth!.shopId;
    const customer = await db.get<Record<string, any>>(
      'SELECT * FROM customers WHERE id = ? AND shop_id = ?',
      [custId, shopId]
    );

    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    if (numAmount > Number(customer.pending_udhar) + 0.01) {
      res.status(400).json({
        error: `Payment ₹${numAmount} exceeds pending Udhar balance of ₹${Number(customer.pending_udhar).toFixed(2)}.`,
      });
      return;
    }

    const paymentId = uuidv4();
    await db.transaction(async (tx) => {
      await tx.run(
        `INSERT INTO customer_payments (id, shop_id, customer_id, amount, payment_method, reference_note, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [paymentId, shopId, customer.id, numAmount, paymentMethod, referenceNote || null, new Date().toISOString()]
      );

      const newPending = Math.max(0, Number((Number(customer.pending_udhar) - numAmount).toFixed(2)));
      const newPaid = Number((Number(customer.total_paid) + numAmount).toFixed(2));

      await tx.run(
        `UPDATE customers SET total_paid = ?, pending_udhar = ?, updated_at = datetime('now')
         WHERE id = ? AND shop_id = ?`,
        [newPaid, newPending, customer.id, shopId]
      );
    });

    const updatedCustomer = await db.get('SELECT * FROM customers WHERE id = ?', [customer.id]);
    const payment = await db.get('SELECT * FROM customer_payments WHERE id = ?', [paymentId]);
    res.status(201).json({ customer: updatedCustomer, payment });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const result = await db.run('DELETE FROM customers WHERE id = ? AND shop_id = ?', [
      String(req.params.id),
      req.auth!.shopId,
    ]);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
