import { v4 as uuidv4 } from 'uuid';
import { getDb, setDbForTesting, type DbClient } from './client.js';

export { getDb, setDbForTesting, type DbClient };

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
export async function seedSampleShopData(db: DbClient, shopId: string) {
  const existing = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM products WHERE shop_id = ?', [shopId]);
  if (Number(existing?.cnt || 0) > 0) {
    return { seeded: false, reason: 'Shop already contains records' };
  }

  await db.transaction(async (tx) => {
    const categories = [
      { id: uuidv4(), name: 'Grains & Staples', description: 'Atta, Rice, Dal & Pulses' },
      { id: uuidv4(), name: 'Edible Oils & Ghee', description: 'Cooking Oils and Desi Ghee' },
      { id: uuidv4(), name: 'Dairy & Bakery', description: 'Milk, Curd, Bread & Butter' },
      { id: uuidv4(), name: 'Snacks & Beverages', description: 'Biscuits, Tea, Noodles & Namkeen' },
      { id: uuidv4(), name: 'Home & Personal Care', description: 'Detergent, Soap & Toothpaste' },
    ];
    for (const c of categories) {
      await tx.run('INSERT INTO categories (id, shop_id, name, description, is_sample) VALUES (?, ?, ?, ?, 1)', [
        c.id,
        shopId,
        c.name,
        c.description,
      ]);
    }

    const suppliers = [
      { id: uuidv4(), name: 'Mahavir Wholesale Traders', phone: '9820112233', address: 'APMC Market, Vashi', gstin: '27AABCM1234F1Z5' },
      { id: uuidv4(), name: 'Shree Ganesh Distributors', phone: '9811445566', address: 'Sadar Bazar, Delhi', gstin: '07AADCS5678G1Z2' },
    ];
    for (const s of suppliers) {
      await tx.run('INSERT INTO suppliers (id, shop_id, name, phone, address, gstin, is_sample) VALUES (?, ?, ?, ?, ?, ?, 1)', [
        s.id,
        shopId,
        s.name,
        s.phone,
        s.address,
        s.gstin,
      ]);
    }

    const products = [
      { id: uuidv4(), cat: 0, sup: 0, name: 'Aashirvaad Shudh Chakki Atta 5kg', sku: 'GRN-001', unit: 'bag', pp: 215, sp: 255, gst: 0, qty: 28, min: 10 },
      { id: uuidv4(), cat: 0, sup: 0, name: 'India Gate Basmati Rice 5kg', sku: 'GRN-002', unit: 'bag', pp: 460, sp: 540, gst: 5, qty: 6, min: 8 },
      { id: uuidv4(), cat: 0, sup: 0, name: 'Toor Dal Unpolished 1kg', sku: 'GRN-003', unit: 'pkt', pp: 142, sp: 175, gst: 0, qty: 42, min: 12 },
      { id: uuidv4(), cat: 1, sup: 1, name: 'Fortune Kachchi Ghani Mustard Oil 1L', sku: 'OIL-001', unit: 'bottle', pp: 138, sp: 168, gst: 5, qty: 4, min: 12 },
      { id: uuidv4(), cat: 1, sup: 1, name: 'Amul Pure Cow Ghee 500ml', sku: 'OIL-002', unit: 'jar', pp: 295, sp: 345, gst: 12, qty: 0, min: 6 },
      { id: uuidv4(), cat: 2, sup: 1, name: 'Amul Taaza Toned Milk 500ml', sku: 'DRY-001', unit: 'pkt', pp: 25, sp: 28, gst: 0, qty: 35, min: 15 },
      { id: uuidv4(), cat: 3, sup: 1, name: 'Tata Tea Gold 250g', sku: 'BEV-001', unit: 'pkt', pp: 130, sp: 160, gst: 5, qty: 19, min: 8 },
      { id: uuidv4(), cat: 3, sup: 0, name: 'Maggi 2-Minute Noodles 70g', sku: 'SNK-001', unit: 'pkt', pp: 11.5, sp: 14, gst: 12, qty: 9, min: 20 },
      { id: uuidv4(), cat: 3, sup: 0, name: 'Parle-G Gold Biscuit 250g', sku: 'SNK-002', unit: 'pkt', pp: 21, sp: 25, gst: 18, qty: 55, min: 15 },
      { id: uuidv4(), cat: 4, sup: 1, name: 'Surf Excel Easy Wash 1kg', sku: 'HPC-001', unit: 'pkt', pp: 118, sp: 142, gst: 18, qty: 64, min: 10 },
    ];
    for (const p of products) {
      await tx.run(
        `INSERT INTO products (id, shop_id, category_id, supplier_id, name, sku, unit, purchase_price, selling_price, gst_rate, quantity, min_stock_level, is_sample)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [p.id, shopId, categories[p.cat].id, suppliers[p.sup].id, p.name, p.sku, p.unit, p.pp, p.sp, p.gst, p.qty, p.min]
      );
    }

    const customers = [
      { id: uuidv4(), name: 'Ramesh Sharma', phone: '9876543210', address: 'Lane 4, Shivaji Nagar', purchases: 4850, paid: 3000, udhar: 1850 },
      { id: uuidv4(), name: 'Sunita Verma', phone: '9822334455', address: 'Flat 202, Sai Residency', purchases: 3200, paid: 2250, udhar: 950 },
      { id: uuidv4(), name: 'Vikram Patel', phone: '9765432109', address: 'Near Railway Crossing', purchases: 6400, paid: 4000, udhar: 2400 },
      { id: uuidv4(), name: 'Anita Deshmukh', phone: '9890123456', address: 'MG Road, Shop 12', purchases: 2150, paid: 2150, udhar: 0 },
    ];
    for (const c of customers) {
      await tx.run(
        `INSERT INTO customers (id, shop_id, name, phone, address, total_purchases, total_paid, pending_udhar, is_sample)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [c.id, shopId, c.name, c.phone, c.address, c.purchases, c.paid, c.udhar]
      );
    }

    await tx.run(
      `INSERT INTO customer_payments (id, shop_id, customer_id, amount, payment_method, reference_note, paid_at, is_sample)
       VALUES (?, ?, ?, ?, 'UPI', 'GPay partial Udhar clearance', ?, 1)`,
      [uuidv4(), shopId, customers[0].id, 1000, daysAgoIso(3)]
    );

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

    for (const sc of saleConfigs) {
      const saleId = uuidv4();
      let total = 0;
      for (const it of sc.items) {
        total += products[it.pIdx].sp * it.qty;
      }
      await tx.run(
        `INSERT INTO sales (id, shop_id, customer_id, subtotal, discount, tax_amount, total_amount, payment_method, sold_at, is_sample)
         VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?, 1)`,
        [saleId, shopId, sc.custIdx !== null ? customers[sc.custIdx].id : null, total, total, sc.method, daysAgoIso(sc.daysAgo)]
      );
      for (const it of sc.items) {
        const prod = products[it.pIdx];
        await tx.run(
          `INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price, cost_price, total_price)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [uuidv4(), saleId, prod.id, prod.name, it.qty, prod.sp, prod.pp, prod.sp * it.qty]
        );
      }
    }

    const expenses = [
      { cat: 'Rent', amt: 12000, date: daysAgoDate(12), method: 'UPI', desc: 'Monthly shop rent - December' },
      { cat: 'Electricity', amt: 2850, date: daysAgoDate(8), method: 'UPI', desc: 'MSEDCL commercial meter bill' },
      { cat: 'Salary', amt: 9500, date: daysAgoDate(6), method: 'Cash', desc: 'Helper Raju monthly salary' },
      { cat: 'Transportation', amt: 650, date: daysAgoDate(4), method: 'Cash', desc: 'Tempo delivery from APMC market' },
      { cat: 'Stock Purchase', amt: 4500, date: daysAgoDate(3), method: 'UPI', desc: 'Wholesale oil & atta restock' },
      { cat: 'Maintenance', amt: 900, date: daysAgoDate(2), method: 'Cash', desc: '' },
      { cat: 'Transportation', amt: 650, date: daysAgoDate(4), method: 'Cash', desc: 'Tempo delivery from APMC market' },
    ];
    for (const e of expenses) {
      await tx.run(
        `INSERT INTO expenses (id, shop_id, category, amount, expense_date, payment_method, description, is_sample)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [uuidv4(), shopId, e.cat, e.amt, e.date, e.method, e.desc]
      );
    }

    const invId = uuidv4();
    await tx.run(
      `INSERT INTO invoices (id, shop_id, customer_id, invoice_number, customer_name, customer_phone, customer_address, subtotal, discount, gst_rate, tax_amount, grand_total, payment_status, payment_method, issued_at, is_sample)
       VALUES (?, ?, ?, 'VM-2026-0001', ?, ?, ?, 1285, 35, 5, 62.5, 1312.5, 'Paid', 'UPI', ?, 1)`,
      [invId, shopId, customers[3].id, customers[3].name, customers[3].phone, customers[3].address, daysAgoIso(1)]
    );

    await tx.run(
      `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, quantity, unit_price, gst_rate, line_total)
       VALUES (?, ?, ?, ?, 3, 255, 0, 765), (?, ?, ?, ?, 3, 175, 0, 525)`,
      [uuidv4(), invId, products[0].id, products[0].name, uuidv4(), invId, products[2].id, products[2].name]
    );
  });

  return { seeded: true };
}

export async function clearSampleShopData(db: DbClient, shopId: string) {
  await db.transaction(async (tx) => {
    await tx.run('DELETE FROM sale_items WHERE sale_id IN (SELECT id FROM sales WHERE shop_id = ? AND is_sample = 1)', [shopId]);
    await tx.run('DELETE FROM sales WHERE shop_id = ? AND is_sample = 1', [shopId]);
    await tx.run('DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE shop_id = ? AND is_sample = 1)', [shopId]);
    await tx.run('DELETE FROM invoices WHERE shop_id = ? AND is_sample = 1', [shopId]);
    await tx.run('DELETE FROM customer_payments WHERE shop_id = ? AND is_sample = 1', [shopId]);
    await tx.run('DELETE FROM customers WHERE shop_id = ? AND is_sample = 1', [shopId]);
    await tx.run('DELETE FROM expenses WHERE shop_id = ? AND is_sample = 1', [shopId]);
    await tx.run('DELETE FROM products WHERE shop_id = ? AND is_sample = 1', [shopId]);
    await tx.run('DELETE FROM suppliers WHERE shop_id = ? AND is_sample = 1', [shopId]);
    await tx.run('DELETE FROM categories WHERE shop_id = ? AND is_sample = 1', [shopId]);
  });
  return { cleared: true };
}
