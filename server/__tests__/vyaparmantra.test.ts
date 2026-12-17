import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { setDbForTesting } from '../db/sqlite.js';
import { getDb, resetDbForTesting } from '../db/client.js';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { validateExtractedInvoice } from '../services/ocrService.js';

let server: http.Server;
let baseUrl = '';
let db: DatabaseSync;

async function req(
  urlPath: string,
  options: { method?: string; token?: string; body?: any; formData?: FormData } = {}
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body && !options.formData) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.formData ? options.formData : options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

beforeAll(async () => {
  db = new DatabaseSync(':memory:');
  setDbForTesting(db);

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('VyaparMantra Backend Integration Suite', () => {
  let tokenA = '';
  let shopIdA = '';
  let tokenB = '';
  let productId = '';
  let customerId = '';

  it('rejects unauthenticated access to protected routes', async () => {
    const res = await req('/api/dashboard/summary');
    expect(res.status).toBe(401);
  });

  it('supports user signup, login, and password recovery', async () => {
    const signupA = await req('/api/auth/signup', {
      method: 'POST',
      body: {
        fullName: 'Ramesh Kirana',
        shopName: 'Ramesh Super Store',
        email: 'ramesh@store.in',
        phone: '9876543210',
        password: 'password123',
        confirmPassword: 'password123',
        shopCategory: 'Kirana / General Store',
        includeSampleData: false,
      },
    });
    expect(signupA.status).toBe(201);
    expect(signupA.data.token).toBeTruthy();
    tokenA = signupA.data.token;
    shopIdA = signupA.data.shop.id;

    // Duplicate email rejected
    const dupSignup = await req('/api/auth/signup', {
      method: 'POST',
      body: {
        fullName: 'Dup',
        shopName: 'Dup Shop',
        email: 'ramesh@store.in',
        password: 'password123',
        confirmPassword: 'password123',
      },
    });
    expect(dupSignup.status).toBe(409);

    // Invalid login rejected
    const badLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'ramesh@store.in', password: 'wrongpassword' },
    });
    expect(badLogin.status).toBe(401);

    // Valid login succeeds
    const goodLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'ramesh@store.in', password: 'password123', rememberMe: true },
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.data.token).toBeTruthy();

    // Forgot & reset password
    const forgot = await req('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'ramesh@store.in' },
    });
    expect(forgot.status).toBe(200);
    expect(forgot.data.devResetCode).toBeTruthy();

    const reset = await req('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: 'ramesh@store.in',
        resetCode: forgot.data.devResetCode,
        newPassword: 'newpassword123',
      },
    });
    expect(reset.status).toBe(200);

    const loginNew = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'ramesh@store.in', password: 'newpassword123' },
    });
    expect(loginNew.status).toBe(200);

    // Second shop user for isolation check
    const signupB = await req('/api/auth/signup', {
      method: 'POST',
      body: {
        fullName: 'Other Owner',
        shopName: 'Other Store',
        email: 'other@store.in',
        password: 'password123',
        confirmPassword: 'password123',
        includeSampleData: false,
      },
    });
    expect(signupB.status).toBe(201);
    tokenB = signupB.data.token;
  });

  it('handles inventory CRUD, stock statuses, and shop isolation', async () => {
    const createProd = await req('/api/inventory', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Tata Salt 1kg',
        sku: 'SALT-01',
        unit: 'pkt',
        purchasePrice: 20,
        sellingPrice: 28,
        quantity: 10,
        minStockLevel: 4,
      },
    });
    expect(createProd.status).toBe(201);
    productId = createProd.data.product.id;

    const invA = await req('/api/inventory', { token: tokenA });
    expect(invA.data.products.length).toBe(1);
    expect(invA.data.products[0].stock_status).toBe('In Stock');

    // Shop B must see 0 products
    const invB = await req('/api/inventory', { token: tokenB });
    expect(invB.data.products.length).toBe(0);

    // Shop B cannot delete Shop A's product
    const delB = await req(`/api/inventory/${productId}`, { method: 'DELETE', token: tokenB });
    expect(delB.status).toBe(404);
  });

  it('handles customers, Udhar credit sales, stock guards, and repayments', async () => {
    const createCust = await req('/api/customers', {
      method: 'POST',
      token: tokenA,
      body: { name: 'Suresh Verma', phone: '9988776655', openingUdhar: 0 },
    });
    expect(createCust.status).toBe(201);
    customerId = createCust.data.customer.id;

    // Insufficient stock sale must fail
    const badSale = await req('/api/sales', {
      method: 'POST',
      token: tokenA,
      body: {
        items: [{ productId, quantity: 25 }],
        paymentMethod: 'Cash',
      },
    });
    expect(badSale.status).toBe(400);
    expect(badSale.data.error).toContain('Insufficient stock');

    // Credit sale of 7 units (10 - 7 = 3 <= minStock 4 -> Low Stock!)
    const creditSale = await req('/api/sales', {
      method: 'POST',
      token: tokenA,
      body: {
        items: [{ productId, quantity: 7 }],
        discount: 6,
        paymentMethod: 'Credit',
        customerId,
      },
    });
    expect(creditSale.status).toBe(201);
    expect(creditSale.data.sale.total_amount).toBe(190); // 7 * 28 - 6 = 190

    // Verify stock deducted and Low Stock triggered
    const invAfter = await req('/api/inventory', { token: tokenA });
    expect(invAfter.data.products[0].quantity).toBe(3);
    expect(invAfter.data.products[0].stock_status).toBe('Low Stock');

    // Verify customer pending Udhar updated to 190
    const custDetail = await req(`/api/customers/${customerId}`, { token: tokenA });
    expect(custDetail.data.customer.pending_udhar).toBe(190);

    // Overpayment rejected
    const overPay = await req(`/api/customers/${customerId}/payments`, {
      method: 'POST',
      token: tokenA,
      body: { amount: 500, paymentMethod: 'UPI' },
    });
    expect(overPay.status).toBe(400);

    // Partial repayment of 100 reduces pending Udhar to 90
    const pay = await req(`/api/customers/${customerId}/payments`, {
      method: 'POST',
      token: tokenA,
      body: { amount: 100, paymentMethod: 'UPI' },
    });
    expect(pay.status).toBe(201);
    expect(pay.data.customer.pending_udhar).toBe(90);
    expect(pay.data.customer.total_paid).toBe(100);
  });

  it('calculates dashboard KPIs, expenses, operations intelligence, and GST invoices accurately', async () => {
    // Add expenses including missing description and duplicate
    await req('/api/expenses', {
      method: 'POST',
      token: tokenA,
      body: { category: 'Electricity', amount: 1200, expenseDate: '2026-12-10', description: '' },
    });
    await req('/api/expenses', {
      method: 'POST',
      token: tokenA,
      body: { category: 'Transportation', amount: 300, expenseDate: '2026-12-11', description: 'Tempo' },
    });
    await req('/api/expenses', {
      method: 'POST',
      token: tokenA,
      body: { category: 'Transportation', amount: 300, expenseDate: '2026-12-11', description: 'Tempo' },
    });

    const dash = await req('/api/dashboard/summary', { token: tokenA });
    expect(dash.status).toBe(200);
    expect(dash.data.kpis.totalRevenue).toBe(190);
    expect(dash.data.kpis.totalExpenses).toBe(1800);
    expect(dash.data.kpis.netProfit).toBe(190 - 1800);
    expect(dash.data.kpis.lowStockAlerts).toBe(1);
    expect(dash.data.kpis.pendingUdhar).toBe(90);

    const ops = await req('/api/operations/intelligence', { token: tokenA });
    expect(ops.status).toBe(200);
    expect(ops.data.restockRecommendations.length).toBe(1);
    expect(ops.data.expenseAnomalies.some((a: any) => a.issueType === 'Missing Description')).toBe(true);
    expect(ops.data.expenseAnomalies.some((a: any) => a.issueType === 'Potential Duplicate')).toBe(true);

    // Create GST Invoice
    const inv = await req('/api/invoices', {
      method: 'POST',
      token: tokenA,
      body: {
        customerId,
        customerName: 'Suresh Verma',
        items: [{ productId, productName: 'Tata Salt 1kg', quantity: 2, unitPrice: 28 }],
        discount: 6,
        gstRate: 5,
      },
    });
    expect(inv.status).toBe(201);
    expect(inv.data.invoice.subtotal).toBe(56);
    expect(inv.data.invoice.tax_amount).toBe(2.5); // (56 - 6) * 5%
    expect(inv.data.invoice.grand_total).toBe(52.5);
  });

  it('validates invoice pilot missing fields, math inconsistencies, duplicates, and unverified status', async () => {
    const dbClient = await getDb();
    // 1. Complete green check
    const green = await validateExtractedInvoice(
      {
        invoice_number: 'SUP-901',
        invoice_date: '2026-12-15',
        seller_name: 'Mahavir Wholesale',
        buyer_name: 'Ramesh Super Store',
        items: [{ product_name: 'Atta', quantity: 2, unit_price: 200, total: 400 }],
        subtotal: 400,
        tax: 20,
        grand_total: 420,
        payment_status: 'Paid',
      },
      dbClient,
      shopIdA
    );
    expect(green.validation_status).toBe('green');
    expect(green.missing_fields.length).toBe(0);

    // 2. Missing fields yellow check
    const yellow = await validateExtractedInvoice(
      {
        invoice_number: null,
        invoice_date: '2026-12-15',
        seller_name: 'Mahavir Wholesale',
        buyer_name: null,
        items: [{ product_name: 'Atta', quantity: 2, unit_price: 200, total: 400 }],
        subtotal: 400,
        tax: null,
        grand_total: 400,
        payment_status: null,
      },
      dbClient,
      shopIdA
    );
    expect(yellow.validation_status).toBe('yellow');
    expect(yellow.missing_fields).toContain('Invoice Number');

    // 3. Math inconsistency red check
    const red = await validateExtractedInvoice(
      {
        invoice_number: 'SUP-902',
        invoice_date: '2026-12-15',
        seller_name: 'Mahavir Wholesale',
        buyer_name: 'Ramesh',
        items: [{ product_name: 'Atta', quantity: 2, unit_price: 200, total: 400 }],
        subtotal: 400,
        tax: 20,
        grand_total: 999, // Wrong total!
        payment_status: 'Paid',
      },
      dbClient,
      shopIdA
    );
    expect(red.validation_status).toBe('red');
    expect(red.inconsistencies.length).toBeGreaterThan(0);

    // 4. Upload image document & ensure verified is false until explicitly confirmed
    const samplePng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );
    const fd = new FormData();
    fd.append('document', new Blob([samplePng], { type: 'image/png' }), 'test-bill.png');
    const uploadRes = await req('/api/invoice-pilot/upload', {
      method: 'POST',
      token: tokenA,
      formData: fd,
    });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.data.document.verified).toBe(false);

    // Confirm and save as expense
    const confirmRes = await req(`/api/invoice-pilot/documents/${uploadRes.data.document.id}/confirm`, {
      method: 'POST',
      token: tokenA,
      body: {
        extractedData: {
          invoice_number: 'BILL-55',
          invoice_date: '2026-12-16',
          seller_name: 'Shree Traders',
          buyer_name: 'Ramesh Super Store',
          items: [{ product_name: 'Oil', quantity: 1, unit_price: 150, total: 150 }],
          subtotal: 150,
          tax: 7.5,
          grand_total: 157.5,
          payment_status: 'Paid',
        },
        saveAs: 'expense',
        expenseCategory: 'Stock Purchase',
      },
    });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.data.document.verified).toBe(true);
    expect(confirmRes.data.savedRecordType).toBe('expense');
  });

  it('validates AI chat inputs and requires GEMINI_API_KEY instead of mocking AI responses', async () => {
    const emptyRes = await req('/api/ai/chat', {
      method: 'POST',
      token: tokenA,
      body: { message: '   ' },
    });
    expect(emptyRes.status).toBe(400);

    const tooLongRes = await req('/api/ai/chat', {
      method: 'POST',
      token: tokenA,
      body: { message: 'a'.repeat(2005) },
    });
    expect(tooLongRes.status).toBe(400);

    const savedKey = env.GEMINI_API_KEY;
    env.GEMINI_API_KEY = '';
    try {
      const aiRes = await req('/api/ai/chat', {
        method: 'POST',
        token: tokenA,
        body: { message: 'How much profit did I make today?' },
      });
      // Without GEMINI_API_KEY configured, backend must return 503 setup error, never fake AI text
      expect(aiRes.status).toBe(503);
      expect(aiRes.data.code).toBe('GEMINI_API_KEY_MISSING');
    } finally {
      env.GEMINI_API_KEY = savedKey;
    }
  });

  it('routes Vercel serverless api/index.ts handler with rewrite query param for signup, login, me, and query params', async () => {
    const { default: vercelHandler } = await import('../../api/index.js');
    const vercelServer = http.createServer((req, res) => vercelHandler(req, res));
    await new Promise<void>((resolve) => vercelServer.listen(0, () => resolve()));

    try {
      const addr = vercelServer.address() as { port: number };
      const vBase = `http://127.0.0.1:${addr.port}`;

      // Simulate Vercel rewrite: /api/auth/signup -> /api/index?__vpath=auth/signup
      const signupRes = await fetch(`${vBase}/api/index?__vpath=auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Vercel Shop Owner',
          shopName: 'Vercel Kirana',
          email: 'vercel-owner@store.in',
          phone: '9876501111',
          password: 'password123',
          confirmPassword: 'password123',
          shopCategory: 'Kirana / General Store',
          includeSampleData: true,
        }),
      });
      expect(signupRes.status).toBe(201);
      const signupJson = (await signupRes.json()) as any;
      expect(signupJson.token).toBeTruthy();

      const loginRes = await fetch(`${vBase}/api/index?__vpath=auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'vercel-owner@store.in', password: 'password123' }),
      });
      expect(loginRes.status).toBe(200);
      const loginJson = (await loginRes.json()) as any;
      expect(loginJson.shop.name).toBe('Vercel Kirana');

      const dashRes = await fetch(`${vBase}/api/index?__vpath=dashboard/summary&range=30d`, {
        headers: { Authorization: `Bearer ${loginJson.token}` },
      });
      expect(dashRes.status).toBe(200);
      const dashJson = (await dashRes.json()) as any;
      expect(dashJson.kpis.totalProducts).toBe(10);

      const meRes = await fetch(`${vBase}/api/auth/me`, {
        headers: { Authorization: `Bearer ${loginJson.token}` },
      });
      expect(meRes.status).toBe(200);
      const meJson = (await meRes.json()) as any;
      expect(meJson.user.email).toBe('vercel-owner@store.in');
    } finally {
      vercelServer.closeAllConnections?.();
      await new Promise<void>((resolve) => vercelServer.close(() => resolve()));
    }
  });

  it('refuses ephemeral /tmp fallback when VERCEL=1 without DATABASE_URL and persists across separate serverless requests', async () => {
    // 1. Verify VERCEL=1 without DATABASE_URL returns 503 DATABASE_NOT_CONFIGURED (never /tmp)
    const prevVercel = process.env.VERCEL;
    const prevDbUrl = process.env.DATABASE_URL;
    const prevDbPath = env.DB_PATH;
    const tempPersistDb = path.join(process.cwd(), 'data', `test-persist-${Date.now()}.db`);

    try {
      process.env.VERCEL = '1';
      delete process.env.DATABASE_URL;
      env.DATABASE_URL = '';
      resetDbForTesting();

      const { default: handlerNoDb } = await import('../../api/index.js');
      const noDbSrv = http.createServer((req, res) => handlerNoDb(req, res));
      await new Promise<void>((resolve) => noDbSrv.listen(0, () => resolve()));
      try {
        const addr = noDbSrv.address() as { port: number };
        const res503 = await fetch(`http://127.0.0.1:${addr.port}/api/index?__vpath=auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: 'NoDb',
            shopName: 'NoDb Mart',
            email: 'nodb@store.in',
            password: 'password123',
            confirmPassword: 'password123',
          }),
        });
        expect(res503.status).toBe(503);
        const body503 = (await res503.json()) as any;
        expect(body503.code).toBe('DATABASE_NOT_CONFIGURED');
      } finally {
        noDbSrv.closeAllConnections?.();
        await new Promise<void>((resolve) => noDbSrv.close(() => resolve()));
      }

      // 2. Verify persistence across two separate serverless instances sharing a persistent DB
      delete process.env.VERCEL;
      env.DB_PATH = tempPersistDb;
      resetDbForTesting();

      const { default: handlerInstA } = await import('../../api/index.js');
      const srvA = http.createServer((req, res) => handlerInstA(req, res));
      await new Promise<void>((resolve) => srvA.listen(0, () => resolve()));
      let savedToken = '';
      let uploadedDocId = '';
      try {
        const addrA = srvA.address() as { port: number };
        const urlA = `http://127.0.0.1:${addrA.port}`;

        const reg = await fetch(`${urlA}/api/index?__vpath=auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: 'Persist Owner',
            shopName: 'Persist Kirana',
            email: 'persist@store.in',
            password: 'password123',
            confirmPassword: 'password123',
            includeSampleData: true,
          }),
        });
        expect(reg.status).toBe(201);
        const regData = (await reg.json()) as any;
        savedToken = regData.token;

        // Upload receipt image into DB uploaded_files table on Instance A
        const samplePng = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
          'base64'
        );
        const fd = new FormData();
        fd.append('document', new Blob([samplePng], { type: 'image/png' }), 'persist-bill.png');
        const upRes = await fetch(`${urlA}/api/index?__vpath=invoice-pilot/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${savedToken}` },
          body: fd,
        });
        expect(upRes.status).toBe(201);
        uploadedDocId = ((await upRes.json()) as any).document.id;
      } finally {
        srvA.closeAllConnections?.();
        await new Promise<void>((resolve) => srvA.close(() => resolve()));
      }

      // Simulate cold start on Instance B (reset cached DB connection)
      resetDbForTesting();
      const { default: handlerInstB } = await import('../../api/index.js');
      const srvB = http.createServer((req, res) => handlerInstB(req, res));
      await new Promise<void>((resolve) => srvB.listen(0, () => resolve()));
      try {
        const addrB = srvB.address() as { port: number };
        const urlB = `http://127.0.0.1:${addrB.port}`;

        const loginB = await fetch(`${urlB}/api/index?__vpath=auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'persist@store.in', password: 'password123' }),
        });
        expect(loginB.status).toBe(200);
        const loginData = (await loginB.json()) as any;
        expect(loginData.shop.name).toBe('Persist Kirana');

        // Verify uploaded file & dashboard persist on Instance B
        const dashB = await fetch(`${urlB}/api/index?__vpath=dashboard/summary`, {
          headers: { Authorization: `Bearer ${savedToken}` },
        });
        expect(dashB.status).toBe(200);
        const dashData = (await dashB.json()) as any;
        expect(dashData.kpis.totalProducts).toBe(10);

        const fileB = await fetch(`${urlB}/api/index?__vpath=invoice-pilot/documents/${uploadedDocId}/file`, {
          headers: { Authorization: `Bearer ${savedToken}` },
        });
        expect(fileB.status).toBe(200);
      } finally {
        srvB.closeAllConnections?.();
        await new Promise<void>((resolve) => srvB.close(() => resolve()));
      }
    } finally {
      if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
      else delete process.env.VERCEL;
      if (prevDbUrl !== undefined) process.env.DATABASE_URL = prevDbUrl;
      env.DB_PATH = prevDbPath;
      resetDbForTesting();
      for (const suffix of ['', '-wal', '-shm']) {
        if (fs.existsSync(`${tempPersistDb}${suffix}`)) {
          try {
            fs.unlinkSync(`${tempPersistDb}${suffix}`);
          } catch {
            // ignore Windows file lock delay
          }
        }
      }
    }
  });
});
