import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const db = await getDb();
    const invoices = await db.all<Record<string, any>>(
      'SELECT * FROM invoices WHERE shop_id = ? ORDER BY issued_at DESC',
      [req.auth!.shopId]
    );
    const enriched = await Promise.all(
      invoices.map(async (inv) => ({
        ...inv,
        items: await db.all('SELECT * FROM invoice_items WHERE invoice_id = ?', [inv.id]),
      }))
    );
    res.json({ invoices: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res) => {
  const {
    customerId,
    customerName,
    customerPhone,
    customerAddress,
    items,
    discount = 0,
    gstRate = 0,
    paymentStatus = 'Paid',
    paymentMethod = 'Cash',
    notes,
    deductStock = false,
  } = req.body || {};

  if (!customerName || !String(customerName).trim()) {
    res.status(400).json({ error: 'Customer name is required.' });
    return;
  }
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'At least one invoice line item is required.' });
    return;
  }

  const disc = Number(discount || 0);
  const gst = Number(gstRate || 0);
  if (Number.isNaN(disc) || disc < 0 || Number.isNaN(gst) || gst < 0) {
    res.status(400).json({ error: 'Discount and GST rate must be non-negative.' });
    return;
  }

  const db = await getDb();
  const shopId = req.auth!.shopId;

  try {
    const invoiceId = await db.transaction(async (tx) => {
      let subtotal = 0;
      const preparedItems: Array<{
        productId: string | null;
        productName: string;
        qty: number;
        unitPrice: number;
        itemGst: number;
        lineTotal: number;
      }> = [];

      for (const raw of items) {
        const qty = Number(raw.quantity);
        const price = Number(raw.unitPrice);
        const productName = String(raw.productName || '').trim();
        if (!productName || Number.isNaN(qty) || qty <= 0 || Number.isNaN(price) || price < 0) {
          throw new Error('Each invoice item requires a product name, positive quantity, and valid price.');
        }

        const productId: string | null = raw.productId || null;
        if (deductStock && productId) {
          const prod = await tx.get<{ id: string; name: string; quantity: number }>(
            'SELECT id, name, quantity FROM products WHERE id = ? AND shop_id = ?',
            [productId, shopId]
          );
          if (!prod) throw new Error(`Product ${productName} not found in inventory.`);
          if (Number(prod.quantity) < qty) {
            throw new Error(`Insufficient stock for ${prod.name}. Available: ${prod.quantity}.`);
          }
          await tx.run("UPDATE products SET quantity = quantity - ?, updated_at = datetime('now') WHERE id = ?", [
            qty,
            prod.id,
          ]);
        }

        const lineTotal = Number((qty * price).toFixed(2));
        subtotal += lineTotal;
        preparedItems.push({
          productId,
          productName,
          qty,
          unitPrice: price,
          itemGst: Number(raw.gstRate ?? gst),
          lineTotal,
        });
      }

      if (disc > subtotal) {
        throw new Error('Discount cannot exceed subtotal.');
      }

      const taxableAmount = subtotal - disc;
      const taxAmount = Number(((taxableAmount * gst) / 100).toFixed(2));
      const grandTotal = Number((taxableAmount + taxAmount).toFixed(2));

      const countRow = await tx.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM invoices WHERE shop_id = ?', [
        shopId,
      ]);
      const year = new Date().getFullYear();
      const seq = String(Number(countRow?.cnt || 0) + 1).padStart(4, '0');
      const invoiceNumber = `VM-${year}-${seq}`;

      const newInvoiceId = uuidv4();
      const issuedAt = new Date().toISOString();

      await tx.run(
        `INSERT INTO invoices (id, shop_id, customer_id, invoice_number, customer_name, customer_phone, customer_address, subtotal, discount, gst_rate, tax_amount, grand_total, payment_status, payment_method, issued_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newInvoiceId,
          shopId,
          customerId || null,
          invoiceNumber,
          String(customerName).trim(),
          customerPhone || null,
          customerAddress || null,
          Number(subtotal.toFixed(2)),
          disc,
          gst,
          taxAmount,
          grandTotal,
          ['Paid', 'Pending', 'Partial'].includes(paymentStatus) ? paymentStatus : 'Paid',
          paymentMethod,
          issuedAt,
          notes || null,
        ]
      );

      for (const item of preparedItems) {
        await tx.run(
          `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, quantity, unit_price, gst_rate, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [uuidv4(), newInvoiceId, item.productId, item.productName, item.qty, item.unitPrice, item.itemGst, item.lineTotal]
        );
      }

      return newInvoiceId;
    });

    const created = await db.get('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
    const createdItems = await db.all('SELECT * FROM invoice_items WHERE invoice_id = ?', [invoiceId]);
    res.status(201).json({ invoice: { ...created, items: createdItems } });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to generate invoice.' });
  }
});

router.patch('/:id/status', async (req, res, next) => {
  try {
    const { paymentStatus } = req.body || {};
    if (!['Paid', 'Pending', 'Partial'].includes(paymentStatus)) {
      res.status(400).json({ error: 'Invalid payment status.' });
      return;
    }
    const invId = String(req.params.id);
    const db = await getDb();
    const result = await db.run('UPDATE invoices SET payment_status = ? WHERE id = ? AND shop_id = ?', [
      paymentStatus,
      invId,
      req.auth!.shopId,
    ]);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const invoice = await db.get('SELECT * FROM invoices WHERE id = ?', [invId]);
    res.json({ invoice });
  } catch (err) {
    next(err);
  }
});

export default router;
