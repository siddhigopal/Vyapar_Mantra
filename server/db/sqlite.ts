import { DatabaseSync } from 'node:sqlite';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) {
    return dbInstance;
  }
  const targetPath = customPath || env.DB_PATH;
  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (targetPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  initSchema(db);
  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function setDbForTesting(db: DatabaseSync) {
  dbInstance = db;
}

export function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shops (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Kirana / General Store',
      phone TEXT,
      address TEXT,
      gstin TEXT,
      currency TEXT NOT NULL DEFAULT 'INR',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(shop_id, name)
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      address TEXT,
      gstin TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      sku TEXT,
      unit TEXT NOT NULL DEFAULT 'pcs',
      purchase_price REAL NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
      selling_price REAL NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
      gst_rate REAL NOT NULL DEFAULT 0 CHECK (gst_rate >= 0),
      quantity REAL NOT NULL DEFAULT 0 CHECK (quantity >= 0),
      min_stock_level REAL NOT NULL DEFAULT 5 CHECK (min_stock_level >= 0),
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      address TEXT,
      total_purchases REAL NOT NULL DEFAULT 0,
      total_paid REAL NOT NULL DEFAULT 0,
      pending_udhar REAL NOT NULL DEFAULT 0 CHECK (pending_udhar >= 0),
      notes TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_payments (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      reference_note TEXT,
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      subtotal REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL CHECK (total_amount >= 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'UPI', 'Card', 'Credit')),
      notes TEXT,
      sold_at TEXT NOT NULL DEFAULT (datetime('now')),
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id TEXT PRIMARY KEY,
      sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL CHECK (quantity > 0),
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      cost_price REAL NOT NULL DEFAULT 0,
      total_price REAL NOT NULL CHECK (total_price >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('Rent', 'Electricity', 'Transportation', 'Salary', 'Stock Purchase', 'Maintenance', 'Other')),
      amount REAL NOT NULL CHECK (amount >= 0),
      expense_date TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      description TEXT,
      receipt_path TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      sale_id TEXT REFERENCES sales(id) ON DELETE SET NULL,
      invoice_number TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      customer_address TEXT,
      subtotal REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'Paid' CHECK (payment_status IN ('Paid', 'Pending', 'Partial')),
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      issued_at TEXT NOT NULL DEFAULT (datetime('now')),
      notes TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(shop_id, invoice_number)
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL CHECK (quantity > 0),
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      gst_rate REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL CHECK (line_total >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS uploaded_documents (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      ocr_text TEXT,
      extracted_json TEXT,
      validation_status TEXT NOT NULL DEFAULT 'yellow' CHECK (validation_status IN ('green', 'yellow', 'red')),
      missing_fields TEXT NOT NULL DEFAULT '[]',
      inconsistencies TEXT NOT NULL DEFAULT '[]',
      verified INTEGER NOT NULL DEFAULT 0,
      saved_record_type TEXT,
      saved_record_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_analysis (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      analysis_type TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      tool_calls TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_shop ON products(shop_id);
    CREATE INDEX IF NOT EXISTS idx_sales_shop_date ON sales(shop_id, sold_at);
    CREATE INDEX IF NOT EXISTS idx_expenses_shop_date ON expenses(shop_id, expense_date);
    CREATE INDEX IF NOT EXISTS idx_customers_shop ON customers(shop_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_shop ON invoices(shop_id, issued_at);
  `);
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysAgoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

/**
 * Seeds clearly tagged sample kirana store data (is_sample = 1) for quick exploration.
 * Users can clear sample data anytime from Settings or the dashboard banner.
 */
export function seedSampleShopData(db: DatabaseSync, shopId: string) {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM products WHERE shop_id = ?').get(shopId) as { cnt: number };
  if (existing.cnt > 0) {
    return { seeded: false, reason: 'Shop already contains records' };
  }

  db.exec('BEGIN');
  try {
    // Categories
    const categories = [
      { id: uuidv4(), name: 'Grains & Staples', description: 'Atta, Rice, Dal & Pulses' },
      { id: uuidv4(), name: 'Edible Oils & Ghee', description: 'Cooking Oils and Desi Ghee' },
      { id: uuidv4(), name: 'Dairy & Bakery', description: 'Milk, Curd, Bread & Butter' },
      { id: uuidv4(), name: 'Snacks & Beverages', description: 'Biscuits, Tea, Noodles & Namkeen' },
      { id: uuidv4(), name: 'Home & Personal Care', description: 'Detergent, Soap & Toothpaste' },
    ];
    const insertCat = db.prepare('INSERT INTO categories (id, shop_id, name, description, is_sample) VALUES (?, ?, ?, ?, 1)');
    for (const c of categories) {
      insertCat.run(c.id, shopId, c.name, c.description);
    }

    // Suppliers
    const suppliers = [
      { id: uuidv4(), name: 'Mahavir Wholesale Traders', phone: '9820112233', address: 'APMC Market, Vashi', gstin: '27AABCM1234F1Z5' },
      { id: uuidv4(), name: 'Shree Ganesh Distributors', phone: '9811445566', address: 'Sadar Bazar, Delhi', gstin: '07AADCS5678G1Z2' },
    ];
    const insertSup = db.prepare('INSERT INTO suppliers (id, shop_id, name, phone, address, gstin, is_sample) VALUES (?, ?, ?, ?, ?, ?, 1)');
    for (const s of suppliers) {
      insertSup.run(s.id, shopId, s.name, s.phone, s.address, s.gstin);
    }

    // Products (mix of healthy stock, low stock, out of stock, slow moving & overstocked)
    const products = [
      { id: uuidv4(), cat: 0, sup: 0, name: 'Aashirvaad Shudh Chakki Atta 5kg', sku: 'GRN-001', unit: 'bag', pp: 215, sp: 255, gst: 0, qty: 28, min: 10 },
      { id: uuidv4(), cat: 0, sup: 0, name: 'India Gate Basmati Rice 5kg', sku: 'GRN-002', unit: 'bag', pp: 460, sp: 540, gst: 5, qty: 6, min: 8 }, // Low Stock
      { id: uuidv4(), cat: 0, sup: 0, name: 'Toor Dal Unpolished 1kg', sku: 'GRN-003', unit: 'pkt', pp: 142, sp: 175, gst: 0, qty: 42, min: 12 },
      { id: uuidv4(), cat: 1, sup: 1, name: 'Fortune Kachchi Ghani Mustard Oil 1L', sku: 'OIL-001', unit: 'bottle', pp: 138, sp: 168, gst: 5, qty: 4, min: 12 }, // Low Stock
      { id: uuidv4(), cat: 1, sup: 1, name: 'Amul Pure Cow Ghee 500ml', sku: 'OIL-002', unit: 'jar', pp: 295, sp: 345, gst: 12, qty: 0, min: 6 }, // Out of Stock
      { id: uuidv4(), cat: 2, sup: 1, name: 'Amul Taaza Toned Milk 500ml', sku: 'DRY-001', unit: 'pkt', pp: 25, sp: 28, gst: 0, qty: 35, min: 15 },
      { id: uuidv4(), cat: 3, sup: 1, name: 'Tata Tea Gold 250g', sku: 'BEV-001', unit: 'pkt', pp: 130, sp: 160, gst: 5, qty: 19, min: 8 },
      { id: uuidv4(), cat: 3, sup: 0, name: 'Maggi 2-Minute Noodles 70g', sku: 'SNK-001', unit: 'pkt', pp: 11.5, sp: 14, gst: 12, qty: 9, min: 20 }, // Low Stock
      { id: uuidv4(), cat: 3, sup: 0, name: 'Parle-G Gold Biscuit 250g', sku: 'SNK-002', unit: 'pkt', pp: 21, sp: 25, gst: 18, qty: 55, min: 15 },
      { id: uuidv4(), cat: 4, sup: 1, name: 'Surf Excel Easy Wash 1kg', sku: 'HPC-001', unit: 'pkt', pp: 118, sp: 142, gst: 18, qty: 64, min: 10 }, // Overstocked / slow
    ];
    const insertProd = db.prepare(`
      INSERT INTO products (id, shop_id, category_id, supplier_id, name, sku, unit, purchase_price, selling_price, gst_rate, quantity, min_stock_level, is_sample)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const p of products) {
      insertProd.run(p.id, shopId, categories[p.cat].id, suppliers[p.sup].id, p.name, p.sku, p.unit, p.pp, p.sp, p.gst, p.qty, p.min);
    }

    // Customers (with Udhar balances)
    const customers = [
      { id: uuidv4(), name: 'Ramesh Sharma', phone: '9876543210', address: 'Lane 4, Shivaji Nagar', purchases: 4850, paid: 3000, udhar: 1850 },
      { id: uuidv4(), name: 'Sunita Verma', phone: '9822334455', address: 'Flat 202, Sai Residency', purchases: 3200, paid: 2250, udhar: 950 },
      { id: uuidv4(), name: 'Vikram Patel', phone: '9765432109', address: 'Near Railway Crossing', purchases: 6400, paid: 4000, udhar: 2400 },
      { id: uuidv4(), name: 'Anita Deshmukh', phone: '9890123456', address: 'MG Road, Shop 12', purchases: 2150, paid: 2150, udhar: 0 },
    ];
    const insertCust = db.prepare(`
      INSERT INTO customers (id, shop_id, name, phone, address, total_purchases, total_paid, pending_udhar, is_sample)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const c of customers) {
      insertCust.run(c.id, shopId, c.name, c.phone, c.address, c.purchases, c.paid, c.udhar);
    }

    // Sample payment
    db.prepare(`
      INSERT INTO customer_payments (id, shop_id, customer_id, amount, payment_method, reference_note, paid_at, is_sample)
      VALUES (?, ?, ?, ?, 'UPI', 'GPay partial Udhar clearance', ?, 1)
    `).run(uuidv4(), shopId, customers[0].id, 1000, daysAgoIso(3));

    // Sample Sales across last 14 days
    const saleConfigs = [
      { daysAgo: 0, method: 'UPI', custIdx: 3, items: [{ pIdx: 0, qty: 3 }, { pIdx: 5, qty: 8 }, { pIdx: 7, qty: 10 }] },
      { daysAgo: 0, method: 'Cash', custIdx: null, items: [{ pIdx: 3, qty: 4 }, { pIdx: 6, qty: 3 }] },
      { daysAgo: 1, method: 'Credit', custIdx: 0, items: [{ pIdx: 1, qty: 2 }, { pIdx: 2, qty: 4 }] },
      { daysAgo: 2, method: 'UPI', custIdx: null, items: [{ pIdx: 5, qty: 12 }, { pIdx: 8, qty: 8 }, { pIdx: 0, qty: 2 }] },
      { daysAgo: 3, method: 'Card', custIdx: 3, items: [{ pIdx: 3, qty: 5 }, { pIdx: 6, qty: 4 }] },
      { daysAgo: 4, method: 'Credit', custIdx: 2, items: [{ pIdx: 0, qty: 4 }, { pIdx: 1, qty: 2 }] },
      { daysAgo: 5, method: 'Cash', custIdx: null, items: [{ pIdx: 7, qty: 15 }, { pIdx: 8, qty: 10 }, { pIdx: 2, qty: 3 }] },
      { daysAgo: 7, method: 'UPI', custIdx: null, items: [{ pIdx: 0, qty: 5 }, { pIdx: 3, qty: 4 }, { pIdx: 5, qty: 10 }] },
      { daysAgo: 10, method: 'Cash', custIdx: null, items: [{ pIdx: 2, qty: 6 }, { pIdx: 6, qty: 5 }, { pIdx: 9, qty: 2 }] },
      { daysAgo: 13, method: 'Credit', custIdx: 1, items: [{ pIdx: 3, qty: 3 }, { pIdx: 0, qty: 2 }] },
    ];

    const insertSale = db.prepare(`
      INSERT INTO sales (id, shop_id, customer_id, subtotal, discount, tax_amount, total_amount, payment_method, sold_at, is_sample)
      VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?, 1)
    `);
    const insertSaleItem = db.prepare(`
      INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price, cost_price, total_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const sc of saleConfigs) {
      const saleId = uuidv4();
      let total = 0;
      for (const it of sc.items) {
        total += products[it.pIdx].sp * it.qty;
      }
      insertSale.run(
        saleId,
        shopId,
        sc.custIdx !== null ? customers[sc.custIdx].id : null,
        total,
        total,
        sc.method,
        daysAgoIso(sc.daysAgo)
      );
      for (const it of sc.items) {
        const prod = products[it.pIdx];
        insertSaleItem.run(uuidv4(), saleId, prod.id, prod.name, it.qty, prod.sp, prod.pp, prod.sp * it.qty);
      }
    }

    // Sample Expenses (includes an intentional duplicate & empty description for Expense Intelligence)
    const expenses = [
      { cat: 'Rent', amt: 12000, date: daysAgoDate(12), method: 'UPI', desc: 'Monthly shop rent - December' },
      { cat: 'Electricity', amt: 2850, date: daysAgoDate(8), method: 'UPI', desc: 'MSEDCL commercial meter bill' },
      { cat: 'Salary', amt: 9500, date: daysAgoDate(6), method: 'Cash', desc: 'Helper Raju monthly salary' },
      { cat: 'Transportation', amt: 650, date: daysAgoDate(4), method: 'Cash', desc: 'Tempo delivery from APMC market' },
      { cat: 'Stock Purchase', amt: 4500, date: daysAgoDate(3), method: 'UPI', desc: 'Wholesale oil & atta restock' },
      { cat: 'Maintenance', amt: 900, date: daysAgoDate(2), method: 'Cash', desc: '' }, // Missing description for AI Expense Intelligence
      { cat: 'Transportation', amt: 650, date: daysAgoDate(4), method: 'Cash', desc: 'Tempo delivery from APMC market' }, // Duplicate for detection
    ];
    const insertExp = db.prepare(`
      INSERT INTO expenses (id, shop_id, category, amount, expense_date, payment_method, description, is_sample)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const e of expenses) {
      insertExp.run(uuidv4(), shopId, e.cat, e.amt, e.date, e.method, e.desc);
    }

    // Sample Invoice
    const invId = uuidv4();
    db.prepare(`
      INSERT INTO invoices (id, shop_id, customer_id, invoice_number, customer_name, customer_phone, customer_address, subtotal, discount, gst_rate, tax_amount, grand_total, payment_status, payment_method, issued_at, is_sample)
      VALUES (?, ?, ?, 'VM-2026-0001', ?, ?, ?, 1285, 35, 5, 62.5, 1312.5, 'Paid', 'UPI', ?, 1)
    `).run(invId, shopId, customers[3].id, customers[3].name, customers[3].phone, customers[3].address, daysAgoIso(1));

    db.prepare(`
      INSERT INTO invoice_items (id, invoice_id, product_id, product_name, quantity, unit_price, gst_rate, line_total)
      VALUES (?, ?, ?, ?, 3, 255, 0, 765), (?, ?, ?, ?, 3, 175, 0, 525)
    `).run(uuidv4(), invId, products[0].id, products[0].name, uuidv4(), invId, products[2].id, products[2].name);

    db.exec('COMMIT');
    return { seeded: true };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function clearSampleShopData(db: DatabaseSync, shopId: string) {
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM sale_items WHERE sale_id IN (SELECT id FROM sales WHERE shop_id = ? AND is_sample = 1)').run(shopId);
    db.prepare('DELETE FROM sales WHERE shop_id = ? AND is_sample = 1').run(shopId);
    db.prepare('DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE shop_id = ? AND is_sample = 1)').run(shopId);
    db.prepare('DELETE FROM invoices WHERE shop_id = ? AND is_sample = 1').run(shopId);
    db.prepare('DELETE FROM customer_payments WHERE shop_id = ? AND is_sample = 1').run(shopId);
    db.prepare('DELETE FROM customers WHERE shop_id = ? AND is_sample = 1').run(shopId);
    db.prepare('DELETE FROM expenses WHERE shop_id = ? AND is_sample = 1').run(shopId);
    db.prepare('DELETE FROM products WHERE shop_id = ? AND is_sample = 1').run(shopId);
    db.prepare('DELETE FROM suppliers WHERE shop_id = ? AND is_sample = 1').run(shopId);
    db.prepare('DELETE FROM categories WHERE shop_id = ? AND is_sample = 1').run(shopId);
    db.exec('COMMIT');
    return { cleared: true };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
