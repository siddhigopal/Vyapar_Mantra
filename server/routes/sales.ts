import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';

const router = Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const { paymentMethod, startDate, endDate } = req.query as Record<string, string | undefined>;
  const db = getDb();

  const clauses = ['s.shop_id = ?'];
  const params: Array<string> = [req.auth!.shopId];

  if (paymentMethod) {
    clauses.push('s.payment_method = ?');
    params.push(paymentMethod);
  }
  if (startDate) {
    clauses.push('s.sold_at >= ?');
    params.push(`${startDate.slice(0, 10)}T00:00:00.000Z`);
  }
  if (endDate) {
    clauses.push('s.sold_at <= ?');
    params.push(`${endDate.slice(0, 10)}T23:59:59.999Z`);
  }

  const sales = db
    .prepare(
      `SELECT s.*, c.name as customer_name, c.phone as customer_phone
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY s.sold_at DESC`
    )
    .all(...params) as Array<Record<string, any>>;

  const getItems = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?');
  const enriched = sales.map((s) => ({
    ...s,
    items: getItems.all(s.id),
  }));

  res.json({ sales: enriched });
});

router.post('/', (req, res) => {
  const { items, discount = 0, paymentMethod, customerId, notes } = req.body || {};
  const validMethods = ['Cash', 'UPI', 'Card', 'Credit'];

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'At least one product item is required for a sale.' });
    return;
  }
  if (!validMethods.includes(paymentMethod)) {
    res.status(400).json({ error: 'Payment method must be Cash, UPI, Card, or Credit.' });
    return;
  }
  if (paymentMethod === 'Credit' && !customerId) {
    res.status(400).json({ error: 'Please select a customer for Credit (Udhar) sales.' });
    return;
  }

  const disc = Number(discount || 0);
  if (Number.isNaN(disc) || disc < 0) {
    res.status(400).json({ error: 'Discount must be a non-negative number.' });
    return;
  }

  const db = getDb();
  const shopId = req.auth!.shopId;

  if (customerId) {
    const cust = db.prepare('SELECT id FROM customers WHERE id = ? AND shop_id = ?').get(customerId, shopId);
    if (!cust) {
      res.status(404).json({ error: 'Selected customer not found in your shop.' });
      return;
    }
  }

  db.exec('BEGIN');
  try {
    let subtotal = 0;
    const preparedItems: Array<{
      productId: string;
      name: string;
      qty: number;
      unitPrice: number;
      costPrice: number;
      lineTotal: number;
    }> = [];

    // Aggregate quantities per productId to guard against duplicate line items exceeding stock
    const requestedQtyMap = new Map<string, number>();
    for (const rawItem of items) {
      const pid = String(rawItem.productId || '');
      const qty = Number(rawItem.quantity);
      if (!pid || Number.isNaN(qty) || qty <= 0) {
        throw new Error('Each item must specify a valid product and positive quantity.');
      }
      requestedQtyMap.set(pid, (requestedQtyMap.get(pid) || 0) + qty);
    }

    for (const [pid, totalQty] of requestedQtyMap.entries()) {
      const prod = db
        .prepare('SELECT id, name, quantity, selling_price, purchase_price FROM products WHERE id = ? AND shop_id = ?')
        .get(pid, shopId) as
        | { id: string; name: string; quantity: number; selling_price: number; purchase_price: number }
        | undefined;
      if (!prod) {
        throw new Error('One or more selected products do not exist in your inventory.');
      }
      if (prod.quantity < totalQty) {
        throw new Error(
          `Insufficient stock for "${prod.name}". Available: ${prod.quantity}, Requested: ${totalQty}.`
        );
      }
    }

    for (const rawItem of items) {
      const prod = db
        .prepare('SELECT id, name, selling_price, purchase_price FROM products WHERE id = ? AND shop_id = ?')
        .get(String(rawItem.productId), shopId) as {
        id: string;
        name: string;
        selling_price: number;
        purchase_price: number;
      };
      const qty = Number(rawItem.quantity);
      const unitPrice =
        rawItem.unitPrice !== undefined && Number(rawItem.unitPrice) >= 0
          ? Number(rawItem.unitPrice)
          : prod.selling_price;
      const lineTotal = Number((unitPrice * qty).toFixed(2));
      subtotal += lineTotal;

      preparedItems.push({
        productId: prod.id,
        name: prod.name,
        qty,
        unitPrice,
        costPrice: prod.purchase_price,
        lineTotal,
      });

      db.prepare(
        `UPDATE products SET quantity = quantity - ?, updated_at = datetime('now') WHERE id = ? AND shop_id = ?`
      ).run(qty, prod.id, shopId);
    }

    if (disc > subtotal) {
      throw new Error('Discount cannot exceed the sale subtotal.');
    }

    const totalAmount = Number((subtotal - disc).toFixed(2));
    const saleId = uuidv4();
    const soldAt = new Date().toISOString();

    db.prepare(
      `INSERT INTO sales (id, shop_id, customer_id, subtotal, discount, tax_amount, total_amount, payment_method, notes, sold_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
    ).run(saleId, shopId, customerId || null, Number(subtotal.toFixed(2)), disc, totalAmount, paymentMethod, notes || null, soldAt);

    const insertItem = db.prepare(
      `INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price, cost_price, total_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of preparedItems) {
      insertItem.run(uuidv4(), saleId, item.productId, item.name, item.qty, item.unitPrice, item.costPrice, item.lineTotal);
    }

    // Update customer purchase & Udhar credit balance
    if (customerId) {
      if (paymentMethod === 'Credit') {
        db.prepare(
          `UPDATE customers SET
             total_purchases = total_purchases + ?,
             pending_udhar = pending_udhar + ?,
             updated_at = datetime('now')
           WHERE id = ? AND shop_id = ?`
        ).run(totalAmount, totalAmount, customerId, shopId);
      } else {
        db.prepare(
          `UPDATE customers SET
             total_purchases = total_purchases + ?,
             total_paid = total_paid + ?,
             updated_at = datetime('now')
           WHERE id = ? AND shop_id = ?`
        ).run(totalAmount, totalAmount, customerId, shopId);
      }
    }

    db.exec('COMMIT');

    const createdSale = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
    const createdItems = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(saleId);
    res.status(201).json({ sale: { ...createdSale, items: createdItems } });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message || 'Failed to record sale.' });
  }
});

export default router;
