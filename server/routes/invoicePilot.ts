import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import { env, getIntegrationStatus } from '../config/env.js';
import {
  extractTextFromDocument,
  validateExtractedInvoice,
  type ExtractedInvoiceData,
} from '../services/ocrService.js';
import { extractInvoiceWithGemini, AiConfigError } from '../services/geminiService.js';

const router = Router();
router.use(requireAuth);

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const dir = path.join(env.UPLOAD_DIR, 'invoices');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.bin';
    cb(null, `${Date.now()}-${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype.toLowerCase())) {
      cb(new Error('Only PDF, JPG, PNG, and WEBP documents are supported.'));
      return;
    }
    cb(null, true);
  },
});

function formatDocRow(row: Record<string, any>) {
  return {
    ...row,
    verified: Boolean(row.verified),
    extracted_json: row.extracted_json ? JSON.parse(row.extracted_json) : null,
    missing_fields: row.missing_fields ? JSON.parse(row.missing_fields) : [],
    inconsistencies: row.inconsistencies ? JSON.parse(row.inconsistencies) : [],
  };
}

router.get('/documents', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM uploaded_documents WHERE shop_id = ? ORDER BY created_at DESC')
    .all(req.auth!.shopId) as Array<Record<string, any>>;
  res.json({ documents: rows.map(formatDocRow) });
});

router.get('/documents/:id', (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM uploaded_documents WHERE id = ? AND shop_id = ?')
    .get(req.params.id, req.auth!.shopId) as Record<string, any> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  res.json({ document: formatDocRow(row) });
});

router.get('/documents/:id/file', (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT storage_path, file_type FROM uploaded_documents WHERE id = ? AND shop_id = ?')
    .get(req.params.id, req.auth!.shopId) as { storage_path: string; file_type: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const fullPath = path.resolve(env.UPLOAD_DIR, row.storage_path);
  if (!fullPath.startsWith(env.UPLOAD_DIR) || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Uploaded file not found on server.' });
    return;
  }
  res.type(row.file_type);
  res.sendFile(fullPath);
});

router.post('/upload', upload.single('document'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please select a PDF, JPG, or PNG invoice/receipt to upload.' });
    return;
  }

  const db = getDb();
  const shopId = req.auth!.shopId;
  const docId = uuidv4();
  const relPath = path.relative(env.UPLOAD_DIR, req.file.path).replace(/\\/g, '/');

  let ocrText = '';
  try {
    ocrText = await extractTextFromDocument(req.file.path, req.file.mimetype);
  } catch (ocrErr: any) {
    ocrText = '';
    console.warn('OCR warning:', ocrErr?.message);
  }

  let extracted: ExtractedInvoiceData = {
    invoice_number: null,
    invoice_date: null,
    seller_name: null,
    buyer_name: null,
    items: [],
    tax: null,
    subtotal: null,
    grand_total: null,
    payment_status: null,
    document_category: 'Expense Receipt',
  };

  let aiWarning: string | null = null;
  let aiExtractionUsed = false;

  const status = getIntegrationStatus();
  if (status.geminiConfigured) {
    try {
      extracted = await extractInvoiceWithGemini({
        ocrText,
        filePath: req.file.path,
        mimeType: req.file.mimetype,
      });
      aiExtractionUsed = true;
    } catch (err: any) {
      if (err instanceof AiConfigError) {
        aiWarning = err.message;
      } else {
        aiWarning = `AI extraction failed (${err?.message || 'unknown error'}). Real OCR text was still captured; review or enter fields manually.`;
      }
    }
  } else {
    aiWarning =
      'GEMINI_API_KEY is not configured. Local OCR extracted raw text below; add GEMINI_API_KEY to .env for automatic AI field structuring, or fill/verify the fields manually.';
  }

  const validation = validateExtractedInvoice(extracted, db, shopId);

  // IMPORTANT: verified is strictly 0 (false) until user reviews & confirms!
  db.prepare(
    `INSERT INTO uploaded_documents (id, shop_id, file_name, file_type, storage_path, ocr_text, extracted_json, validation_status, missing_fields, inconsistencies, verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(
    docId,
    shopId,
    req.file.originalname,
    req.file.mimetype,
    relPath,
    ocrText,
    JSON.stringify(extracted),
    validation.validation_status,
    JSON.stringify(validation.missing_fields),
    JSON.stringify(validation.inconsistencies)
  );

  const created = db.prepare('SELECT * FROM uploaded_documents WHERE id = ?').get(docId) as Record<string, any>;
  res.status(201).json({
    document: formatDocRow(created),
    aiExtractionUsed,
    aiWarning,
  });
});

// Re-validate edited fields before final confirmation
router.put('/documents/:id', (req, res) => {
  const { extractedData } = req.body || {};
  if (!extractedData) {
    res.status(400).json({ error: 'extractedData is required.' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM uploaded_documents WHERE id = ? AND shop_id = ?')
    .get(req.params.id, req.auth!.shopId);

  if (!existing) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  const validation = validateExtractedInvoice(extractedData, db, req.auth!.shopId, req.params.id);

  db.prepare(
    `UPDATE uploaded_documents SET
       extracted_json = ?,
       validation_status = ?,
       missing_fields = ?,
       inconsistencies = ?,
       updated_at = datetime('now')
     WHERE id = ? AND shop_id = ?`
  ).run(
    JSON.stringify(extractedData),
    validation.validation_status,
    JSON.stringify(validation.missing_fields),
    JSON.stringify(validation.inconsistencies),
    req.params.id,
    req.auth!.shopId
  );

  const updated = db.prepare('SELECT * FROM uploaded_documents WHERE id = ?').get(req.params.id) as Record<string, any>;
  res.json({ document: formatDocRow(updated) });
});

// User confirms & saves extracted document to database (Expense or Invoice)
router.post('/documents/:id/confirm', (req, res) => {
  const { extractedData, saveAs = 'expense', expenseCategory = 'Stock Purchase', paymentMethod = 'Cash' } = req.body || {};
  const db = getDb();
  const shopId = req.auth!.shopId;

  const doc = db
    .prepare('SELECT * FROM uploaded_documents WHERE id = ? AND shop_id = ?')
    .get(req.params.id, shopId) as Record<string, any> | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  const data: ExtractedInvoiceData = extractedData || (doc.extracted_json ? JSON.parse(doc.extracted_json) : {});
  const validation = validateExtractedInvoice(data, db, shopId, doc.id);

  let savedRecordId: string | null = null;
  let savedRecordType: string | null = null;

  db.exec('BEGIN');
  try {
    if (saveAs === 'expense') {
      const expenseId = uuidv4();
      const amount = Number(data.grand_total || data.subtotal || 0);
      const expenseDate =
        data.invoice_date && /^\d{4}-\d{2}-\d{2}/.test(data.invoice_date)
          ? data.invoice_date.slice(0, 10)
          : new Date().toISOString().slice(0, 10);
      const desc = `${data.seller_name ? `${data.seller_name} ` : ''}${data.invoice_number ? `(Inv #${data.invoice_number})` : ''}`.trim() || doc.file_name;

      db.prepare(
        `INSERT INTO expenses (id, shop_id, category, amount, expense_date, payment_method, description, receipt_path)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(expenseId, shopId, expenseCategory, Math.max(0, amount), expenseDate, paymentMethod, desc, doc.storage_path);

      savedRecordId = expenseId;
      savedRecordType = 'expense';
    } else if (saveAs === 'invoice') {
      const invoiceId = uuidv4();
      const invNum =
        data.invoice_number && String(data.invoice_number).trim()
          ? String(data.invoice_number).trim()
          : `PI-${Date.now().toString().slice(-6)}`;
      const subtotal = Number(data.subtotal || data.grand_total || 0);
      const tax = Number(data.tax || 0);
      const grandTotal = Number(data.grand_total || subtotal + tax);

      db.prepare(
        `INSERT INTO invoices (id, shop_id, invoice_number, customer_name, subtotal, discount, gst_rate, tax_amount, grand_total, payment_status, payment_method, issued_at, notes)
         VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?)`
      ).run(
        invoiceId,
        shopId,
        invNum,
        data.buyer_name || data.seller_name || 'Walk-in / Supplier',
        subtotal,
        tax,
        grandTotal,
        data.payment_status === 'Pending' ? 'Pending' : 'Paid',
        paymentMethod,
        data.invoice_date ? new Date(data.invoice_date).toISOString() : new Date().toISOString(),
        `Imported from AI Invoice Pilot (${doc.file_name})`
      );

      if (Array.isArray(data.items) && data.items.length > 0) {
        const insertItem = db.prepare(
          `INSERT INTO invoice_items (id, invoice_id, product_name, quantity, unit_price, gst_rate, line_total)
           VALUES (?, ?, ?, ?, ?, 0, ?)`
        );
        for (const it of data.items) {
          const qty = Math.max(1, Number(it.quantity || 1));
          const price = Math.max(0, Number(it.unit_price || 0));
          const total = Number(it.total ?? qty * price);
          insertItem.run(uuidv4(), invoiceId, it.product_name || 'Item', qty, price, total);
        }
      }

      savedRecordId = invoiceId;
      savedRecordType = 'invoice';
    }

    db.prepare(
      `UPDATE uploaded_documents SET
         extracted_json = ?,
         validation_status = ?,
         missing_fields = ?,
         inconsistencies = ?,
         verified = 1,
         saved_record_type = ?,
         saved_record_id = ?,
         updated_at = datetime('now')
       WHERE id = ? AND shop_id = ?`
    ).run(
      JSON.stringify(data),
      validation.validation_status,
      JSON.stringify(validation.missing_fields),
      JSON.stringify(validation.inconsistencies),
      savedRecordType,
      savedRecordId,
      doc.id,
      shopId
    );

    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM uploaded_documents WHERE id = ?').get(doc.id) as Record<string, any>;
    res.json({ document: formatDocRow(updated), savedRecordType, savedRecordId });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message || 'Failed to save confirmed document.' });
  }
});

router.delete('/documents/:id', (req, res) => {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM uploaded_documents WHERE id = ? AND shop_id = ?')
    .run(req.params.id, req.auth!.shopId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  res.json({ success: true });
});

export default router;
