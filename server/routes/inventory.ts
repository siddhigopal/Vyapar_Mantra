import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import { getInventoryStatus, getOperationsIntelligence } from '../services/analyticsService.js';

const router = Router();
router.use(requireAuth);

router.get('/categories', async (req, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all('SELECT * FROM categories WHERE shop_id = ? ORDER BY name ASC', [req.auth!.shopId]);
    res.json({ categories: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const { name, description } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const db = await getDb();
    const id = uuidv4();
    try {
      await db.run('INSERT INTO categories (id, shop_id, name, description) VALUES (?, ?, ?, ?)', [
        id,
        req.auth!.shopId,
        String(name).trim(),
        description ? String(description).trim() : null,
      ]);
    } catch {
      res.status(409).json({ error: 'Category already exists.' });
      return;
    }
    const category = await db.get('SELECT * FROM categories WHERE id = ?', [id]);
    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

router.get('/suppliers', async (req, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all('SELECT * FROM suppliers WHERE shop_id = ? ORDER BY name ASC', [req.auth!.shopId]);
    res.json({ suppliers: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/suppliers', async (req, res, next) => {
  try {
    const { name, phone, email, address, gstin } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Supplier name is required.' });
      return;
    }
    const db = await getDb();
    const id = uuidv4();
    await db.run(
      'INSERT INTO suppliers (id, shop_id, name, phone, email, address, gstin) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, req.auth!.shopId, String(name).trim(), phone || null, email || null, address || null, gstin || null]
    );
    const supplier = await db.get('SELECT * FROM suppliers WHERE id = ?', [id]);
    res.status(201).json({ supplier });
  } catch (err) {
    next(err);
  }
});

router.delete('/suppliers/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const result = await db.run('DELETE FROM suppliers WHERE id = ? AND shop_id = ?', [
      String(req.params.id),
      req.auth!.shopId,
    ]);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const { search, category, status } = req.query as Record<string, string | undefined>;
    const db = await getDb();
    const data = await getInventoryStatus(db, req.auth!.shopId, { category, status });

    let products = data.products;
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      products = products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.sku && String(p.sku).toLowerCase().includes(q)) ||
          (p.category_name && String(p.category_name).toLowerCase().includes(q)) ||
          (p.supplier_name && String(p.supplier_name).toLowerCase().includes(q))
      );
    }

    const ops = await getOperationsIntelligence(db, req.auth!.shopId);

    res.json({
      summary: {
        totalProducts: data.totalProducts,
        inStockCount: data.inStockCount,
        lowStockCount: data.lowStockCount,
        outOfStockCount: data.outOfStockCount,
        totalInventoryCostValue: data.totalInventoryCostValue,
        totalInventoryRetailValue: data.totalInventoryRetailValue,
      },
      products,
      restockSuggestions: ops.restockRecommendations,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const {
      name,
      sku,
      categoryId,
      supplierId,
      unit,
      purchasePrice,
      sellingPrice,
      gstRate,
      quantity,
      minStockLevel,
    } = req.body || {};

    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Product name is required.' });
      return;
    }
    const pp = Number(purchasePrice ?? 0);
    const sp = Number(sellingPrice ?? 0);
    const qty = Number(quantity ?? 0);
    const minLvl = Number(minStockLevel ?? 5);
    const gst = Number(gstRate ?? 0);

    if ([pp, sp, qty, minLvl, gst].some((n) => Number.isNaN(n) || n < 0)) {
      res.status(400).json({ error: 'Prices, quantities, GST, and minimum stock must be non-negative numbers.' });
      return;
    }

    const db = await getDb();
    const id = uuidv4();
    await db.run(
      `INSERT INTO products (id, shop_id, category_id, supplier_id, name, sku, unit, purchase_price, selling_price, gst_rate, quantity, min_stock_level)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.auth!.shopId,
        categoryId || null,
        supplierId || null,
        String(name).trim(),
        sku ? String(sku).trim() : null,
        unit ? String(unit).trim() : 'pcs',
        pp,
        sp,
        gst,
        qty,
        minLvl,
      ]
    );

    const product = await db.get('SELECT * FROM products WHERE id = ?', [id]);
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const {
      name,
      sku,
      categoryId,
      supplierId,
      unit,
      purchasePrice,
      sellingPrice,
      gstRate,
      quantity,
      minStockLevel,
    } = req.body || {};

    const prodId = String(req.params.id);
    const db = await getDb();
    const existing = await db.get('SELECT id FROM products WHERE id = ? AND shop_id = ?', [
      prodId,
      req.auth!.shopId,
    ]);

    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const numericChecks = [purchasePrice, sellingPrice, quantity, minStockLevel, gstRate].filter(
      (v) => v !== undefined
    );
    if (numericChecks.some((v) => Number.isNaN(Number(v)) || Number(v) < 0)) {
      res.status(400).json({ error: 'Numeric values must be non-negative.' });
      return;
    }

    await db.run(
      `UPDATE products SET
         name = COALESCE(?, name),
         sku = COALESCE(?, sku),
         category_id = ?,
         supplier_id = ?,
         unit = COALESCE(?, unit),
         purchase_price = COALESCE(?, purchase_price),
         selling_price = COALESCE(?, selling_price),
         gst_rate = COALESCE(?, gst_rate),
         quantity = COALESCE(?, quantity),
         min_stock_level = COALESCE(?, min_stock_level),
         updated_at = datetime('now')
       WHERE id = ? AND shop_id = ?`,
      [
        name !== undefined ? String(name).trim() : null,
        sku !== undefined ? String(sku).trim() : null,
        categoryId !== undefined ? categoryId || null : null,
        supplierId !== undefined ? supplierId || null : null,
        unit !== undefined ? String(unit).trim() : null,
        purchasePrice !== undefined ? Number(purchasePrice) : null,
        sellingPrice !== undefined ? Number(sellingPrice) : null,
        gstRate !== undefined ? Number(gstRate) : null,
        quantity !== undefined ? Number(quantity) : null,
        minStockLevel !== undefined ? Number(minStockLevel) : null,
        prodId,
        req.auth!.shopId,
      ]
    );

    const product = await db.get('SELECT * FROM products WHERE id = ?', [prodId]);
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const result = await db.run('DELETE FROM products WHERE id = ? AND shop_id = ?', [
      String(req.params.id),
      req.auth!.shopId,
    ]);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
