import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { paymentMethod, startDate, endDate } = req.query as Record<string, string | undefined>;
    const db = await getDb();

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

    const sales = await db.all<Record<string, any>>(
      `SELECT s.*, c.name as customer_name, c.phone as customer_phone
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY s.sold_at DESC`,
      params
    );

    const enriched = await Promise.all(
      sales.map(async (s) => ({
        ...s,
        items: await db.all('SELECT * FROM sale_items WHERE sale_id = ?', [s.id]),
      }))
    );

    res.json({ sales: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res) => {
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

  const db = await getDb();
  const shopId = req.auth!.shopId;

  if (customerId) {
    const cust = await db.get('SELECT id FROM customers WHERE id = ? AND shop_id = ?', [customerId, shopId]);
    if (!cust) {
      res.status(404).json({ error: 'Selected customer not found in your shop.' });
      return;
    }
  }

  try {
    const saleId = await db.transaction(async (tx) => {
      let subtotal = 0;
      const preparedItems: Array<{
        productId: string;
        name: string;
        qty: number;
        unitPrice: number;
        costPrice: number;
        lineTotal: number;
      }> = [];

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
        const prod = await tx.get<{
          id: string;
          name: string;
          quantity: number;
          selling_price: number;
          purchase_price: number;
        }>('SELECT id, name, quantity, selling_price, purchase_price FROM products WHERE id = ? AND shop_id = ?', [
          pid,
          shopId,
        ]);
        if (!prod) {
          throw new Error('One or more selected products do not exist in your inventory.');
        }
        if (Number(prod.quantity) < totalQty) {
          throw new Error(
            `Insufficient stock for "${prod.name}". Available: ${prod.quantity}, Requested: ${totalQty}.`
          );
        }
      }

      for (const rawItem of items) {
        const prod = (await tx.get<{
          id: string;
          name: string;
          selling_price: number;
          purchase_price: number;
        }>('SELECT id, name, selling_price, purchase_price FROM products WHERE id = ? AND shop_id = ?', [
          String(rawItem.productId),
          shopId,
        ]))!;
        const qty = Number(rawItem.quantity);
        const unitPrice =
          rawItem.unitPrice !== undefined && Number(rawItem.unitPrice) >= 0
            ? Number(rawItem.unitPrice)
            : Number(prod.selling_price);
        const lineTotal = Number((unitPrice * qty).toFixed(2));
        subtotal += lineTotal;

        preparedItems.push({
          productId: prod.id,
          name: prod.name,
          qty,
          unitPrice,
          costPrice: Number(prod.purchase_price),
          lineTotal,
        });

        await tx.run(
          "UPDATE products SET quantity = quantity - ?, updated_at = datetime('now') WHERE id = ? AND shop_id = ?",
          [qty, prod.id, shopId]
        );
      }

      if (disc > subtotal) {
        throw new Error('Discount cannot exceed the sale subtotal.');
      }

      const totalAmount = Number((subtotal - disc).toFixed(2));
      const newSaleId = uuidv4();
      const soldAt = new Date().toISOString();

      await tx.run(
        `INSERT INTO sales (id, shop_id, customer_id, subtotal, discount, tax_amount, total_amount, payment_method, notes, sold_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        [
          newSaleId,
          shopId,
          customerId || null,
          Number(subtotal.toFixed(2)),
          disc,
          totalAmount,
          paymentMethod,
          notes || null,
          soldAt,
        ]
      );

      for (const item of preparedItems) {
        await tx.run(
          `INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price, cost_price, total_price)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [uuidv4(), newSaleId, item.productId, item.name, item.qty, item.unitPrice, item.costPrice, item.lineTotal]
        );
      }

      if (customerId) {
        if (paymentMethod === 'Credit') {
          await tx.run(
            `UPDATE customers SET
               total_purchases = total_purchases + ?,
               pending_udhar = pending_udhar + ?,
               updated_at = datetime('now')
             WHERE id = ? AND shop_id = ?`,
            [totalAmount, totalAmount, customerId, shopId]
          );
        } else {
          await tx.run(
            `UPDATE customers SET
               total_purchases = total_purchases + ?,
               total_paid = total_paid + ?,
               updated_at = datetime('now')
             WHERE id = ? AND shop_id = ?`,
            [totalAmount, totalAmount, customerId, shopId]
          );
        }
      }

      return newSaleId;
    });

    const createdSale = await db.get('SELECT * FROM sales WHERE id = ?', [saleId]);
    const createdItems = await db.all('SELECT * FROM sale_items WHERE sale_id = ?', [saleId]);
    res.status(201).json({ sale: { ...createdSale, items: createdItems } });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to record sale.' });
  }
});

export default router;
