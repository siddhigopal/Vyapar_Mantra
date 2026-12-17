import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import {
  getTotalSales,
  getTotalExpenses,
  getNetProfit,
  getInventoryStatus,
  getCustomerCredits,
  getSalesTrends,
  getMonthlyRevenueAndProfit,
  getTopSellingProducts,
} from '../services/analyticsService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { startDate, endDate, days } = req.query as Record<string, string | undefined>;
    const filter = {
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      days: days ? Number(days) : 30,
    };

    const db = await getDb();
    const shopId = req.auth!.shopId;

    const [sales, expenses, profit, inventory, credits, dailySales, monthly, topProducts] = await Promise.all([
      getTotalSales(db, shopId, filter),
      getTotalExpenses(db, shopId, filter),
      getNetProfit(db, shopId, filter),
      getInventoryStatus(db, shopId),
      getCustomerCredits(db, shopId),
      getSalesTrends(db, shopId, filter.days && filter.days <= 90 ? filter.days : 30),
      getMonthlyRevenueAndProfit(db, shopId),
      getTopSellingProducts(db, shopId, 10, filter.days),
    ]);

    const weeklyMap = new Map<string, { week: string; revenue: number; expenses: number; profit: number }>();
    dailySales.forEach((d, idx) => {
      const weekNum = `Week ${Math.floor(idx / 7) + 1}`;
      const prev = weeklyMap.get(weekNum) || { week: weekNum, revenue: 0, expenses: 0, profit: 0 };
      prev.revenue = Number((prev.revenue + d.revenue).toFixed(2));
      prev.expenses = Number((prev.expenses + d.expenses).toFixed(2));
      prev.profit = Number((prev.profit + d.profit).toFixed(2));
      weeklyMap.set(weekNum, prev);
    });

    res.json({
      sales,
      expenses,
      profit,
      inventory: {
        totalProducts: inventory.totalProducts,
        inStockCount: inventory.inStockCount,
        lowStockCount: inventory.lowStockCount,
        outOfStockCount: inventory.outOfStockCount,
        totalInventoryCostValue: inventory.totalInventoryCostValue,
        totalInventoryRetailValue: inventory.totalInventoryRetailValue,
        products: inventory.products,
      },
      credits,
      dailySales,
      weeklySales: Array.from(weeklyMap.values()),
      monthly,
      topProducts,
    });
  } catch (err) {
    next(err);
  }
});

function escapeCsv(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

router.get('/export', async (req, res, next) => {
  try {
    const { type = 'sales' } = req.query as { type?: string };
    const db = await getDb();
    const shopId = req.auth!.shopId;
    let headers: string[] = [];
    let rows: Array<Array<unknown>> = [];

    if (type === 'sales') {
      headers = ['Sale ID', 'Date', 'Payment Method', 'Subtotal', 'Discount', 'Total Amount'];
      const data = await db.all<Record<string, any>>(
        'SELECT id, sold_at, payment_method, subtotal, discount, total_amount FROM sales WHERE shop_id = ? ORDER BY sold_at DESC',
        [shopId]
      );
      rows = data.map((r) => [r.id, r.sold_at, r.payment_method, r.subtotal, r.discount, r.total_amount]);
    } else if (type === 'expenses') {
      headers = ['Expense ID', 'Date', 'Category', 'Amount', 'Payment Method', 'Description'];
      const data = await db.all<Record<string, any>>(
        'SELECT id, expense_date, category, amount, payment_method, description FROM expenses WHERE shop_id = ? ORDER BY expense_date DESC',
        [shopId]
      );
      rows = data.map((r) => [r.id, r.expense_date, r.category, r.amount, r.payment_method, r.description]);
    } else if (type === 'inventory') {
      headers = ['SKU', 'Product', 'Category', 'Unit', 'Purchase Price', 'Selling Price', 'Quantity', 'Min Stock', 'Status'];
      const inv = await getInventoryStatus(db, shopId);
      rows = inv.products.map((p) => [
        p.sku || '',
        p.name,
        p.category_name || '',
        p.unit,
        p.purchase_price,
        p.selling_price,
        p.quantity,
        p.min_stock_level,
        p.stock_status,
      ]);
    } else if (type === 'customers') {
      headers = ['Customer', 'Phone', 'Total Purchases', 'Total Paid', 'Pending Udhar'];
      const cred = await getCustomerCredits(db, shopId);
      rows = cred.customers.map((c) => [c.name, c.phone || '', c.total_purchases, c.total_paid, c.pending_udhar]);
    } else {
      res.status(400).json({ error: 'Unknown export type. Use sales, expenses, inventory, or customers.' });
      return;
    }

    const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="vyaparmantra-${type}-report.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

export default router;
