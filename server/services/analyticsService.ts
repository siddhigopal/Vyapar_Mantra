import type { DatabaseSync } from 'node:sqlite';

export interface DateRangeFilter {
  startDate?: string;
  endDate?: string;
  days?: number;
}

function resolveDateBounds(filter?: DateRangeFilter): { startIso: string | null; endIso: string | null; startDateStr: string | null; endDateStr: string | null } {
  if (filter?.startDate || filter?.endDate) {
    const startDateStr = filter.startDate ? filter.startDate.slice(0, 10) : null;
    const endDateStr = filter.endDate ? filter.endDate.slice(0, 10) : null;
    return {
      startIso: startDateStr ? `${startDateStr}T00:00:00.000Z` : null,
      endIso: endDateStr ? `${endDateStr}T23:59:59.999Z` : null,
      startDateStr,
      endDateStr,
    };
  }
  if (filter?.days && filter.days > 0) {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - filter.days);
    return {
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      startDateStr: start.toISOString().slice(0, 10),
      endDateStr: end.toISOString().slice(0, 10),
    };
  }
  return { startIso: null, endIso: null, startDateStr: null, endDateStr: null };
}

export function getTotalSales(
  db: DatabaseSync,
  shopId: string,
  options?: DateRangeFilter & { paymentMethod?: string }
) {
  const { startIso, endIso } = resolveDateBounds(options);
  const clauses = ['shop_id = ?'];
  const params: Array<string | number> = [shopId];

  if (startIso) {
    clauses.push('sold_at >= ?');
    params.push(startIso);
  }
  if (endIso) {
    clauses.push('sold_at <= ?');
    params.push(endIso);
  }
  if (options?.paymentMethod) {
    clauses.push('payment_method = ?');
    params.push(options.paymentMethod);
  }

  const where = clauses.join(' AND ');
  const agg = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount), 0) as totalRevenue,
              COUNT(*) as totalTransactions,
              COALESCE(AVG(total_amount), 0) as averageBillValue,
              COALESCE(SUM(discount), 0) as totalDiscounts
       FROM sales WHERE ${where}`
    )
    .get(...params) as {
      totalRevenue: number;
      totalTransactions: number;
      averageBillValue: number;
      totalDiscounts: number;
    };

  const byMethod = db
    .prepare(
      `SELECT payment_method as method, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as amount
       FROM sales WHERE ${where} GROUP BY payment_method`
    )
    .all(...params) as Array<{ method: string; count: number; amount: number }>;

  return {
    totalRevenue: Number(agg.totalRevenue.toFixed(2)),
    totalTransactions: agg.totalTransactions,
    averageBillValue: Number(agg.averageBillValue.toFixed(2)),
    totalDiscounts: Number(agg.totalDiscounts.toFixed(2)),
    byPaymentMethod: byMethod,
  };
}

export function getTotalExpenses(
  db: DatabaseSync,
  shopId: string,
  options?: DateRangeFilter & { category?: string }
) {
  const { startDateStr, endDateStr } = resolveDateBounds(options);
  const clauses = ['shop_id = ?'];
  const params: Array<string | number> = [shopId];

  if (startDateStr) {
    clauses.push('expense_date >= ?');
    params.push(startDateStr);
  }
  if (endDateStr) {
    clauses.push('expense_date <= ?');
    params.push(endDateStr);
  }
  if (options?.category) {
    clauses.push('category = ?');
    params.push(options.category);
  }

  const where = clauses.join(' AND ');
  const agg = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) as totalExpenses, COUNT(*) as expenseCount
       FROM expenses WHERE ${where}`
    )
    .get(...params) as { totalExpenses: number; expenseCount: number };

  const byCategory = db
    .prepare(
      `SELECT category, COUNT(*) as count, COALESCE(SUM(amount), 0) as amount
       FROM expenses WHERE ${where} GROUP BY category ORDER BY amount DESC`
    )
    .all(...params) as Array<{ category: string; count: number; amount: number }>;

  return {
    totalExpenses: Number(agg.totalExpenses.toFixed(2)),
    expenseCount: agg.expenseCount,
    byCategory,
  };
}

export function getNetProfit(db: DatabaseSync, shopId: string, options?: DateRangeFilter) {
  const sales = getTotalSales(db, shopId, options);
  const expenses = getTotalExpenses(db, shopId, options);

  // Also compute cost of goods sold (COGS) from sale_items for gross profit insight
  const { startIso, endIso } = resolveDateBounds(options);
  const clauses = ['s.shop_id = ?'];
  const params: Array<string | number> = [shopId];
  if (startIso) {
    clauses.push('s.sold_at >= ?');
    params.push(startIso);
  }
  if (endIso) {
    clauses.push('s.sold_at <= ?');
    params.push(endIso);
  }
  const cogsRow = db
    .prepare(
      `SELECT COALESCE(SUM(si.cost_price * si.quantity), 0) as cogs
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE ${clauses.join(' AND ')}`
    )
    .get(...params) as { cogs: number };

  const grossProfit = Number((sales.totalRevenue - cogsRow.cogs).toFixed(2));
  const netProfit = Number((sales.totalRevenue - expenses.totalExpenses).toFixed(2));
  const netProfitAfterCogs = Number((sales.totalRevenue - cogsRow.cogs - expenses.totalExpenses).toFixed(2));
  const profitMarginPct = sales.totalRevenue > 0 ? Number(((netProfit / sales.totalRevenue) * 100).toFixed(2)) : 0;

  return {
    totalRevenue: sales.totalRevenue,
    totalExpenses: expenses.totalExpenses,
    cogs: Number(cogsRow.cogs.toFixed(2)),
    grossProfit,
    netProfit,
    netProfitAfterCogs,
    profitMarginPct,
  };
}

export interface ProductInventoryRow {
  id: string;
  shop_id: string;
  category_id: string | null;
  supplier_id: string | null;
  name: string;
  sku: string | null;
  unit: string;
  purchase_price: number;
  selling_price: number;
  gst_rate: number;
  quantity: number;
  min_stock_level: number;
  is_sample: number;
  created_at: string;
  updated_at: string;
  category_name: string | null;
  supplier_name: string | null;
}

export function getInventoryStatus(
  db: DatabaseSync,
  shopId: string,
  options?: { category?: string; status?: string }
) {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, s.name as supplier_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.shop_id = ?
       ORDER BY p.name ASC`
    )
    .all(shopId) as unknown as ProductInventoryRow[];

  const enriched = rows
    .map((p) => {
      const stockStatus =
        p.quantity <= 0 ? 'Out of Stock' : p.quantity <= p.min_stock_level ? 'Low Stock' : 'In Stock';
      return {
        ...p,
        stock_status: stockStatus,
        stock_value: Number((p.quantity * p.purchase_price).toFixed(2)),
        retail_value: Number((p.quantity * p.selling_price).toFixed(2)),
      };
    })
    .filter((p) => {
      if (options?.category && p.category_name?.toLowerCase() !== options.category.toLowerCase()) return false;
      if (options?.status && p.stock_status.toLowerCase() !== options.status.toLowerCase()) return false;
      return true;
    });

  const totalProducts = enriched.length;
  const inStockCount = enriched.filter((p) => p.stock_status === 'In Stock').length;
  const lowStockCount = enriched.filter((p) => p.stock_status === 'Low Stock').length;
  const outOfStockCount = enriched.filter((p) => p.stock_status === 'Out of Stock').length;
  const totalInventoryCostValue = Number(enriched.reduce((acc, p) => acc + p.stock_value, 0).toFixed(2));
  const totalInventoryRetailValue = Number(enriched.reduce((acc, p) => acc + p.retail_value, 0).toFixed(2));

  return {
    totalProducts,
    inStockCount,
    lowStockCount,
    outOfStockCount,
    totalInventoryCostValue,
    totalInventoryRetailValue,
    products: enriched,
  };
}

export function getLowStockProducts(db: DatabaseSync, shopId: string) {
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.unit, p.quantity, p.min_stock_level, p.purchase_price, p.selling_price,
              c.name as category_name, s.name as supplier_name, s.phone as supplier_phone
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.shop_id = ? AND p.quantity <= p.min_stock_level
       ORDER BY p.quantity ASC`
    )
    .all(shopId) as Array<Record<string, any>>;

  return rows.map((r) => ({
    ...r,
    stock_status: r.quantity <= 0 ? 'Out of Stock' : 'Low Stock',
    shortfall: Math.max(0, r.min_stock_level * 2 - r.quantity),
  }));
}

export function getCustomerCredits(db: DatabaseSync, shopId: string, onlyPending = false) {
  const sql = onlyPending
    ? 'SELECT * FROM customers WHERE shop_id = ? AND pending_udhar > 0 ORDER BY pending_udhar DESC'
    : 'SELECT * FROM customers WHERE shop_id = ? ORDER BY pending_udhar DESC, name ASC';
  const customers = db.prepare(sql).all(shopId) as Array<Record<string, any>>;
  const totalPendingUdhar = Number(
    customers.reduce((acc, c) => acc + Number(c.pending_udhar || 0), 0).toFixed(2)
  );
  const pendingCustomersCount = customers.filter((c) => Number(c.pending_udhar) > 0).length;

  return {
    totalPendingUdhar,
    pendingCustomersCount,
    totalCustomers: customers.length,
    customers,
  };
}

export function getTopSellingProducts(db: DatabaseSync, shopId: string, limit = 10, days?: number) {
  const { startIso } = resolveDateBounds(days ? { days } : undefined);
  const clauses = ['s.shop_id = ?'];
  const params: Array<string | number> = [shopId];
  if (startIso) {
    clauses.push('s.sold_at >= ?');
    params.push(startIso);
  }
  params.push(limit);

  return db
    .prepare(
      `SELECT si.product_id, si.product_name,
              SUM(si.quantity) as total_quantity_sold,
              SUM(si.total_price) as total_revenue,
              SUM((si.unit_price - si.cost_price) * si.quantity) as estimated_profit
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE ${clauses.join(' AND ')}
       GROUP BY si.product_id, si.product_name
       ORDER BY total_quantity_sold DESC, total_revenue DESC
       LIMIT ?`
    )
    .all(...params) as Array<{
      product_id: string;
      product_name: string;
      total_quantity_sold: number;
      total_revenue: number;
      estimated_profit: number;
    }>;
}

export function getSalesTrends(db: DatabaseSync, shopId: string, days = 14) {
  const { startIso, startDateStr } = resolveDateBounds({ days });
  const salesByDay = db
    .prepare(
      `SELECT substr(sold_at, 1, 10) as date,
              COALESCE(SUM(total_amount), 0) as revenue,
              COUNT(*) as transactions
       FROM sales
       WHERE shop_id = ? AND sold_at >= ?
       GROUP BY substr(sold_at, 1, 10)
       ORDER BY date ASC`
    )
    .all(shopId, startIso!) as Array<{ date: string; revenue: number; transactions: number }>;

  const expensesByDay = db
    .prepare(
      `SELECT expense_date as date, COALESCE(SUM(amount), 0) as expense
       FROM expenses
       WHERE shop_id = ? AND expense_date >= ?
       GROUP BY expense_date
       ORDER BY date ASC`
    )
    .all(shopId, startDateStr!) as Array<{ date: string; expense: number }>;

  const expMap = new Map(expensesByDay.map((e) => [e.date, e.expense]));
  const revMap = new Map(salesByDay.map((s) => [s.date, s]));

  const series: Array<{ date: string; label: string; revenue: number; expenses: number; profit: number; transactions: number }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const isoDate = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const rev = revMap.get(isoDate)?.revenue || 0;
    const tx = revMap.get(isoDate)?.transactions || 0;
    const exp = expMap.get(isoDate) || 0;
    series.push({
      date: isoDate,
      label,
      revenue: Number(rev.toFixed(2)),
      expenses: Number(exp.toFixed(2)),
      profit: Number((rev - exp).toFixed(2)),
      transactions: tx,
    });
  }

  return series;
}

export function getMonthlyRevenueAndProfit(db: DatabaseSync, shopId: string) {
  const salesRows = db
    .prepare(
      `SELECT substr(sold_at, 1, 7) as month, COALESCE(SUM(total_amount), 0) as revenue
       FROM sales WHERE shop_id = ?
       GROUP BY substr(sold_at, 1, 7)
       ORDER BY month ASC`
    )
    .all(shopId) as Array<{ month: string; revenue: number }>;

  const expRows = db
    .prepare(
      `SELECT substr(expense_date, 1, 7) as month, COALESCE(SUM(amount), 0) as expenses
       FROM expenses WHERE shop_id = ?
       GROUP BY substr(expense_date, 1, 7)
       ORDER BY month ASC`
    )
    .all(shopId) as Array<{ month: string; expenses: number }>;

  const months = new Set([...salesRows.map((r) => r.month), ...expRows.map((r) => r.month)]);
  const sMap = new Map(salesRows.map((r) => [r.month, r.revenue]));
  const eMap = new Map(expRows.map((r) => [r.month, r.expenses]));

  return Array.from(months)
    .sort()
    .map((m) => {
      const revenue = Number((sMap.get(m) || 0).toFixed(2));
      const expenses = Number((eMap.get(m) || 0).toFixed(2));
      return {
        month: m,
        revenue,
        expenses,
        profit: Number((revenue - expenses).toFixed(2)),
      };
    });
}

export function getRecentInvoices(db: DatabaseSync, shopId: string, limit = 10) {
  return db
    .prepare(
      `SELECT id, invoice_number, customer_name, grand_total, payment_status, payment_method, issued_at
       FROM invoices WHERE shop_id = ? ORDER BY issued_at DESC LIMIT ?`
    )
    .all(shopId, limit);
}

export function getOperationsIntelligence(db: DatabaseSync, shopId: string) {
  const inv = getInventoryStatus(db, shopId);
  const lookbackDays = 30;
  const { startIso } = resolveDateBounds({ days: lookbackDays });

  const soldByProd = db
    .prepare(
      `SELECT si.product_id, SUM(si.quantity) as sold_qty
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.shop_id = ? AND s.sold_at >= ?
       GROUP BY si.product_id`
    )
    .all(shopId, startIso!) as Array<{ product_id: string; sold_qty: number }>;

  const soldMap = new Map(soldByProd.map((r) => [r.product_id, r.sold_qty]));

  const restockRecommendations: Array<Record<string, any>> = [];
  const slowMovingProducts: Array<Record<string, any>> = [];
  const overstockedProducts: Array<Record<string, any>> = [];

  for (const p of inv.products) {
    const sold30d = soldMap.get(p.id) || 0;
    const avgDailyDemand = Number((sold30d / lookbackDays).toFixed(2));
    const daysUntilStockout =
      avgDailyDemand > 0 ? Math.floor(p.quantity / avgDailyDemand) : p.quantity <= 0 ? 0 : 999;

    // Smart Restocking
    if (p.quantity <= p.min_stock_level || (avgDailyDemand > 0 && daysUntilStockout <= 7)) {
      const target14DayQty = Math.ceil(avgDailyDemand * 14);
      const suggestedReorder = Math.max(p.min_stock_level * 2 - p.quantity, target14DayQty - p.quantity, 5);
      restockRecommendations.push({
        productId: p.id,
        name: p.name,
        unit: p.unit,
        currentStock: p.quantity,
        minStockLevel: p.min_stock_level,
        avgDailyDemand,
        soldLast30Days: sold30d,
        daysUntilStockout: avgDailyDemand > 0 ? daysUntilStockout : null,
        suggestedReorderQty: Math.ceil(suggestedReorder),
        estimatedReorderCost: Number((Math.ceil(suggestedReorder) * p.purchase_price).toFixed(2)),
        supplierName: p.supplier_name || 'Unassigned',
        urgency: p.quantity <= 0 ? 'Critical' : daysUntilStockout <= 3 ? 'High' : 'Medium',
        reason:
          p.quantity <= 0
            ? `Out of stock (0 ${p.unit} remaining) with ${sold30d} ${p.unit} sold in last 30 days.`
            : avgDailyDemand > 0
              ? `Selling ~${avgDailyDemand} ${p.unit}/day; current ${p.quantity} ${p.unit} will run out in ~${daysUntilStockout} days.`
              : `Stock (${p.quantity} ${p.unit}) is at or below minimum threshold (${p.min_stock_level} ${p.unit}).`,
      });
    }

    // Slow-moving products
    if (p.quantity > 0 && sold30d <= 2) {
      slowMovingProducts.push({
        productId: p.id,
        name: p.name,
        currentStock: p.quantity,
        unit: p.unit,
        soldLast30Days: sold30d,
        tiedUpCapital: Number((p.quantity * p.purchase_price).toFixed(2)),
        reason: `Only ${sold30d} ${p.unit} sold in the last 30 days while ${p.quantity} ${p.unit} sits in inventory.`,
      });
    }

    // Overstocked products (> 45 days of supply and > 3x min stock)
    if (p.quantity > p.min_stock_level * 3 && (avgDailyDemand === 0 || daysUntilStockout > 45)) {
      overstockedProducts.push({
        productId: p.id,
        name: p.name,
        currentStock: p.quantity,
        minStockLevel: p.min_stock_level,
        unit: p.unit,
        daysOfSupply: avgDailyDemand > 0 ? daysUntilStockout : null,
        tiedUpCapital: Number((p.quantity * p.purchase_price).toFixed(2)),
        reason:
          avgDailyDemand > 0
            ? `Current stock covers ~${daysUntilStockout} days of demand (>3x min level of ${p.min_stock_level}).`
            : `Stock (${p.quantity} ${p.unit}) is over 3x minimum level (${p.min_stock_level}) with zero recent sales.`,
      });
    }
  }

  // Expense Intelligence
  const allExpenses = db
    .prepare('SELECT * FROM expenses WHERE shop_id = ? ORDER BY expense_date DESC')
    .all(shopId) as Array<Record<string, any>>;

  const expenseAnomalies: Array<{
    expenseId: string;
    issueType: string;
    severity: 'red' | 'yellow';
    category: string;
    amount: number;
    date: string;
    message: string;
    recommendation: string;
  }> = [];

  const seenFingerprints = new Map<string, string>();
  const categoryStats = new Map<string, { sum: number; count: number }>();

  for (const exp of allExpenses) {
    const stat = categoryStats.get(exp.category) || { sum: 0, count: 0 };
    stat.sum += Number(exp.amount || 0);
    stat.count += 1;
    categoryStats.set(exp.category, stat);
  }

  for (const exp of allExpenses) {
    if (!exp.description || String(exp.description).trim().length === 0) {
      expenseAnomalies.push({
        expenseId: exp.id,
        issueType: 'Missing Description',
        severity: 'yellow',
        category: exp.category,
        amount: exp.amount,
        date: exp.expense_date,
        message: `Expense of ₹${exp.amount} on ${exp.expense_date} (${exp.category}) has no description.`,
        recommendation: 'Add vendor or purpose notes for GST & audit clarity.',
      });
    }
    if (!exp.expense_date || !/^\d{4}-\d{2}-\d{2}/.test(String(exp.expense_date))) {
      expenseAnomalies.push({
        expenseId: exp.id,
        issueType: 'Missing or Invalid Date',
        severity: 'red',
        category: exp.category,
        amount: exp.amount,
        date: exp.expense_date || 'N/A',
        message: `Expense in ${exp.category} (₹${exp.amount}) has a missing or malformed date.`,
        recommendation: 'Verify the receipt date and update this record.',
      });
    }
    if (!exp.amount || Number(exp.amount) <= 0) {
      expenseAnomalies.push({
        expenseId: exp.id,
        issueType: 'Missing or Zero Amount',
        severity: 'red',
        category: exp.category,
        amount: exp.amount,
        date: exp.expense_date,
        message: `Expense in ${exp.category} on ${exp.expense_date} has ₹0 or missing amount.`,
        recommendation: 'Enter the exact paid amount or remove the placeholder entry.',
      });
    }

    const fp = `${exp.category}|${Number(exp.amount).toFixed(2)}|${exp.expense_date}`;
    if (seenFingerprints.has(fp)) {
      expenseAnomalies.push({
        expenseId: exp.id,
        issueType: 'Potential Duplicate',
        severity: 'red',
        category: exp.category,
        amount: exp.amount,
        date: exp.expense_date,
        message: `Duplicate ₹${exp.amount} ${exp.category} entry detected on ${exp.expense_date}.`,
        recommendation: 'Check if this bill was entered twice and delete any duplicate.',
      });
    } else {
      seenFingerprints.set(fp, exp.id);
    }

    const stat = categoryStats.get(exp.category);
    if (stat && stat.count >= 2) {
      const avg = stat.sum / stat.count;
      if (Number(exp.amount) > avg * 1.9 && Number(exp.amount) > 500) {
        expenseAnomalies.push({
          expenseId: exp.id,
          issueType: 'Unusual Spending Spike',
          severity: 'yellow',
          category: exp.category,
          amount: exp.amount,
          date: exp.expense_date,
          message: `₹${exp.amount} in ${exp.category} is ${(Number(exp.amount) / avg).toFixed(1)}x the category average (₹${avg.toFixed(0)}).`,
          recommendation: 'Inspect receipt to verify whether this was a one-off bulk charge or billing error.',
        });
      }
    }
  }

  // Business Growth Advisor
  const salesSummary = getTotalSales(db, shopId, { days: 30 });
  const profitSummary = getNetProfit(db, shopId, { days: 30 });
  const credits = getCustomerCredits(db, shopId, true);
  const topProducts = getTopSellingProducts(db, shopId, 3, 30);

  const growthRecommendations: Array<{
    area: string;
    problem: string;
    supportingData: string;
    recommendedAction: string;
    expectedBenefit: string;
  }> = [];

  if (restockRecommendations.length > 0) {
    const criticalNames = restockRecommendations
      .slice(0, 3)
      .map((r) => r.name)
      .join(', ');
    growthRecommendations.push({
      area: 'Prevent Stockout Revenue Loss',
      problem: `${restockRecommendations.length} product(s) are out of stock or running low.`,
      supportingData: `Affected items include ${criticalNames}. Top velocity items drive repeat daily footfall.`,
      recommendedAction: `Place replenishment orders this week for ${restockRecommendations.length} low/out-of-stock SKUs.`,
      expectedBenefit: 'Estimate: Could recover ~10–18% in missed daily basket sales.',
    });
  }

  if (credits.totalPendingUdhar > 0) {
    const topDebtor = credits.customers[0];
    growthRecommendations.push({
      area: 'Customer Credit (Udhar) Cashflow',
      problem: `₹${credits.totalPendingUdhar.toLocaleString('en-IN')} is locked in pending Udhar across ${credits.pendingCustomersCount} customer(s).`,
      supportingData: topDebtor
        ? `Highest pending balance: ${topDebtor.name} owes ₹${Number(topDebtor.pending_udhar).toLocaleString('en-IN')}.`
        : 'Multiple active credit accounts.',
      recommendedAction: 'Send polite UPI payment link reminders via WhatsApp to top 3 Udhar customers and set a 15-day credit cap.',
      expectedBenefit: `Estimate: Collecting 50% of pending Udhar frees ~₹${Math.round(credits.totalPendingUdhar * 0.5).toLocaleString('en-IN')} in working capital.`,
    });
  }

  if (slowMovingProducts.length > 0) {
    const tiedCapital = slowMovingProducts.reduce((a, b) => a + b.tiedUpCapital, 0);
    growthRecommendations.push({
      area: 'Inventory Turnover & Slow Stock',
      problem: `${slowMovingProducts.length} product(s) have minimal movement in the last 30 days.`,
      supportingData: `₹${tiedCapital.toFixed(0)} of purchase capital is tied up in slow-moving items like ${slowMovingProducts[0].name}.`,
      recommendedAction: 'Bundle slow-moving items with top sellers or offer a 5–8% weekend combo discount.',
      expectedBenefit: `Estimate: Unlocking 40% of slow inventory adds ~₹${Math.round(tiedCapital * 0.4).toLocaleString('en-IN')} cash back into fast-moving stock.`,
    });
  }

  if (topProducts.length > 0) {
    growthRecommendations.push({
      area: 'High-Margin Product Promotion',
      problem: 'Profitability can grow faster by spotlighting high-demand items at checkout.',
      supportingData: `Top seller "${topProducts[0].product_name}" generated ₹${Number(topProducts[0].total_revenue).toFixed(0)} across ${topProducts[0].total_quantity_sold} units in 30 days.`,
      recommendedAction: 'Place top-selling staples at eye-level near billing counter and cross-sell complementary items.',
      expectedBenefit: 'Estimate: May increase average bill value by 8–12%.',
    });
  }

  if (expenseAnomalies.length > 0) {
    growthRecommendations.push({
      area: 'Expense Leakage & Hygiene',
      problem: `${expenseAnomalies.length} expense record issue(s) detected (duplicates, missing notes, or spikes).`,
      supportingData: `Last 30 days revenue ₹${salesSummary.totalRevenue.toFixed(0)} vs expenses ₹${profitSummary.totalExpenses.toFixed(0)}.`,
      recommendedAction: 'Audit flagged expenses in the Expense Intelligence tab and digitize paper bills via AI Invoice Pilot.',
      expectedBenefit: 'Estimate: Eliminating duplicate or unverified expenses can improve net margin by 2–5%.',
    });
  }

  return {
    restockRecommendations,
    slowMovingProducts,
    overstockedProducts,
    expenseAnomalies,
    growthRecommendations,
  };
}

export function analyzeBusinessPerformance(db: DatabaseSync, shopId: string, days = 30) {
  const sales = getTotalSales(db, shopId, { days });
  const expenses = getTotalExpenses(db, shopId, { days });
  const profit = getNetProfit(db, shopId, { days });
  const inventory = getInventoryStatus(db, shopId);
  const credits = getCustomerCredits(db, shopId, true);
  const topProducts = getTopSellingProducts(db, shopId, 5, days);
  const lowStock = getLowStockProducts(db, shopId);

  return {
    periodDays: days,
    sales,
    expenses,
    profit,
    inventorySummary: {
      totalProducts: inventory.totalProducts,
      inStockCount: inventory.inStockCount,
      lowStockCount: inventory.lowStockCount,
      outOfStockCount: inventory.outOfStockCount,
      totalInventoryCostValue: inventory.totalInventoryCostValue,
      totalInventoryRetailValue: inventory.totalInventoryRetailValue,
    },
    creditsSummary: {
      totalPendingUdhar: credits.totalPendingUdhar,
      pendingCustomersCount: credits.pendingCustomersCount,
      topDebtors: credits.customers.slice(0, 5),
    },
    topProducts,
    lowStockProducts: lowStock,
  };
}

export function getDashboardSummary(db: DatabaseSync, shopId: string, filter?: DateRangeFilter) {
  const sales = getTotalSales(db, shopId, filter);
  const expenses = getTotalExpenses(db, shopId, filter);
  const profit = getNetProfit(db, shopId, filter);
  const inventory = getInventoryStatus(db, shopId);
  const credits = getCustomerCredits(db, shopId, true);
  const topProducts = getTopSellingProducts(db, shopId, 6, filter?.days);
  const trends = getSalesTrends(db, shopId, filter?.days && filter.days <= 90 ? filter.days : 14);
  const monthly = getMonthlyRevenueAndProfit(db, shopId);
  const ops = getOperationsIntelligence(db, shopId);

  const sampleCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM products WHERE shop_id = ? AND is_sample = 1')
    .get(shopId) as { cnt: number };

  // Real data-driven insights for dashboard AI widget
  const aiInsights: Array<{ type: 'success' | 'warning' | 'info'; title: string; detail: string }> = [];

  if (topProducts.length > 0) {
    aiInsights.push({
      type: 'success',
      title: `Top Seller: ${topProducts[0].product_name}`,
      detail: `${topProducts[0].total_quantity_sold} units sold generating ₹${Number(topProducts[0].total_revenue).toLocaleString('en-IN')}.`,
    });
  }
  if (inventory.lowStockCount + inventory.outOfStockCount > 0) {
    aiInsights.push({
      type: 'warning',
      title: `${inventory.lowStockCount + inventory.outOfStockCount} Product(s) Need Restocking`,
      detail:
        ops.restockRecommendations[0]?.reason ||
        'Some items are below minimum stock level.',
    });
  }
  if (credits.totalPendingUdhar > 0) {
    aiInsights.push({
      type: 'info',
      title: `₹${credits.totalPendingUdhar.toLocaleString('en-IN')} Pending Udhar`,
      detail: `${credits.pendingCustomersCount} customer(s) have open credit balances.`,
    });
  }
  if (expenses.byCategory.length > 0) {
    aiInsights.push({
      type: 'info',
      title: `Highest Expense: ${expenses.byCategory[0].category}`,
      detail: `₹${Number(expenses.byCategory[0].amount).toLocaleString('en-IN')} spent in this category.`,
    });
  }

  return {
    hasSampleData: sampleCountRow.cnt > 0,
    kpis: {
      totalRevenue: sales.totalRevenue,
      totalExpenses: expenses.totalExpenses,
      netProfit: profit.netProfit,
      totalProducts: inventory.totalProducts,
      lowStockAlerts: inventory.lowStockCount + inventory.outOfStockCount,
      pendingUdhar: credits.totalPendingUdhar,
      totalTransactions: sales.totalTransactions,
      profitMarginPct: profit.profitMarginPct,
    },
    charts: {
      dailyTrends: trends,
      monthlyRevenueProfit: monthly,
      expenseBreakdown: expenses.byCategory,
      topSellingProducts: topProducts,
      inventoryDistribution: [
        { name: 'In Stock', value: inventory.inStockCount, color: '#54D6D0' },
        { name: 'Low Stock', value: inventory.lowStockCount, color: '#F59E0B' },
        { name: 'Out of Stock', value: inventory.outOfStockCount, color: '#EF4444' },
      ],
    },
    aiInsights,
  };
}
