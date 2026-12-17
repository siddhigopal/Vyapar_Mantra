import { Router } from 'express';
import multer from 'multer';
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

const upload = multer({
  storage: multer.memoryStorage(),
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

router.get('/documents', async (req, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all<Record<string, any>>(
      'SELECT * FROM uploaded_documents WHERE shop_id = ? ORDER BY created_at DESC',
      [req.auth!.shopId]
    );
    res.json({ documents: rows.map(formatDocRow) });
  } catch (err) {
    next(err);
  }
});

router.get('/documents/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const row = await db.get<Record<string, any>>(
      'SELECT * FROM uploaded_documents WHERE id = ? AND shop_id = ?',
      [String(req.params.id), req.auth!.shopId]
    );
    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: formatDocRow(row) });
  } catch (err) {
    next(err);
  }
});

router.get('/documents/:id/file', async (req, res, next) => {
  try {
    const db = await getDb();
    const row = await db.get<{ storage_path: string; file_type: string }>(
      'SELECT storage_path, file_type FROM uploaded_documents WHERE id = ? AND shop_id = ?',
      [String(req.params.id), req.auth!.shopId]
    );
    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    if (row.storage_path.startsWith('dbfile:')) {
      const fileId = row.storage_path.slice('dbfile:'.length);
      const fileRow = await db.get<{ mime_type: string; data_base64: string }>(
        'SELECT mime_type, data_base64 FROM uploaded_files WHERE id = ? AND shop_id = ?',
        [fileId, req.auth!.shopId]
      );
      if (!fileRow) {
        res.status(404).json({ error: 'Document file not found in database.' });
        return;
      }
      res.type(fileRow.mime_type);
      res.send(Buffer.from(fileRow.data_base64, 'base64'));
      return;
    }

    res.status(404).json({ error: 'Uploaded file unavailable.' });
  } catch (err) {
    next(err);
  }
});

router.post('/upload', upload.single('document'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a PDF, JPG, or PNG invoice/receipt to upload.' });
      return;
    }

    const db = await getDb();
    const shopId = req.auth!.shopId;
    const docId = uuidv4();
    const fileId = uuidv4();
    const storageRef = `dbfile:${fileId}`;

    await db.run(
      `INSERT INTO uploaded_files (id, shop_id, file_name, mime_type, data_base64)
       VALUES (?, ?, ?, ?, ?)`,
      [fileId, shopId, req.file.originalname, req.file.mimetype, req.file.buffer.toString('base64')]
    );

    let ocrText = '';
    try {
      ocrText = await extractTextFromDocument(req.file.buffer, req.file.mimetype);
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
          fileBuffer: req.file.buffer,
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

    const validation = await validateExtractedInvoice(extracted, db, shopId);

    await db.run(
      `INSERT INTO uploaded_documents (id, shop_id, file_name, file_type, storage_path, ocr_text, extracted_json, validation_status, missing_fields, inconsistencies, verified)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        docId,
        shopId,
        req.file.originalname,
        req.file.mimetype,
        storageRef,
        ocrText,
        JSON.stringify(extracted),
        validation.validation_status,
        JSON.stringify(validation.missing_fields),
        JSON.stringify(validation.inconsistencies),
      ]
    );

    const created = (await db.get<Record<string, any>>('SELECT * FROM uploaded_documents WHERE id = ?', [docId]))!;
    res.status(201).json({
      document: formatDocRow(created),
      aiExtractionUsed,
      aiWarning,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/documents/:id', async (req, res, next) => {
  try {
    const { extractedData } = req.body || {};
    if (!extractedData) {
      res.status(400).json({ error: 'extractedData is required.' });
      return;
    }

    const docId = String(req.params.id);
    const db = await getDb();
    const existing = await db.get('SELECT id FROM uploaded_documents WHERE id = ? AND shop_id = ?', [
      docId,
      req.auth!.shopId,
    ]);

    if (!existing) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const validation = await validateExtractedInvoice(extractedData, db, req.auth!.shopId, docId);

    await db.run(
      `UPDATE uploaded_documents SET
         extracted_json = ?,
         validation_status = ?,
         missing_fields = ?,
         inconsistencies = ?,
         updated_at = datetime('now')
       WHERE id = ? AND shop_id = ?`,
      [
        JSON.stringify(extractedData),
        validation.validation_status,
        JSON.stringify(validation.missing_fields),
        JSON.stringify(validation.inconsistencies),
        docId,
        req.auth!.shopId,
      ]
    );

    const updated = (await db.get<Record<string, any>>('SELECT * FROM uploaded_documents WHERE id = ?', [docId]))!;
    res.json({ document: formatDocRow(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/documents/:id/confirm', async (req, res) => {
  const { extractedData, saveAs = 'expense', expenseCategory = 'Stock Purchase', paymentMethod = 'Cash' } =
    req.body || {};
  const docId = String(req.params.id);
  const db = await getDb();
  const shopId = req.auth!.shopId;

  const doc = await db.get<Record<string, any>>(
    'SELECT * FROM uploaded_documents WHERE id = ? AND shop_id = ?',
    [docId, shopId]
  );

  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  const data: ExtractedInvoiceData = extractedData || (doc.extracted_json ? JSON.parse(doc.extracted_json) : {});
  const validation = await validateExtractedInvoice(data, db, shopId, doc.id);

  try {
    let savedRecordId: string | null = null;
    let savedRecordType: string | null = null;

    await db.transaction(async (tx) => {
      if (saveAs === 'expense') {
        const expenseId = uuidv4();
        const amount = Number(data.grand_total || data.subtotal || 0);
        const expenseDate =
          data.invoice_date && /^\d{4}-\d{2}-\d{2}/.test(data.invoice_date)
            ? data.invoice_date.slice(0, 10)
            : new Date().toISOString().slice(0, 10);
        const desc =
          `${data.seller_name ? `${data.seller_name} ` : ''}${data.invoice_number ? `(Inv #${data.invoice_number})` : ''}`.trim() ||
          doc.file_name;

        await tx.run(
          `INSERT INTO expenses (id, shop_id, category, amount, expense_date, payment_method, description, receipt_path)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [expenseId, shopId, expenseCategory, Math.max(0, amount), expenseDate, paymentMethod, desc, doc.storage_path]
        );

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

        await tx.run(
          `INSERT INTO invoices (id, shop_id, invoice_number, customer_name, subtotal, discount, gst_rate, tax_amount, grand_total, payment_status, payment_method, issued_at, notes)
           VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?)`,
          [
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
            `Imported from AI Invoice Pilot (${doc.file_name})`,
          ]
        );

        if (Array.isArray(data.items) && data.items.length > 0) {
          for (const it of data.items) {
            const qty = Math.max(1, Number(it.quantity || 1));
            const price = Math.max(0, Number(it.unit_price || 0));
            const total = Number(it.total ?? qty * price);
            await tx.run(
              `INSERT INTO invoice_items (id, invoice_id, product_name, quantity, unit_price, gst_rate, line_total)
               VALUES (?, ?, ?, ?, ?, 0, ?)`,
              [uuidv4(), invoiceId, it.product_name || 'Item', qty, price, total]
            );
          }
        }

        savedRecordId = invoiceId;
        savedRecordType = 'invoice';
      }

      await tx.run(
        `UPDATE uploaded_documents SET
           extracted_json = ?,
           validation_status = ?,
           missing_fields = ?,
           inconsistencies = ?,
           verified = 1,
           saved_record_type = ?,
           saved_record_id = ?,
           updated_at = datetime('now')
         WHERE id = ? AND shop_id = ?`,
        [
          JSON.stringify(data),
          validation.validation_status,
          JSON.stringify(validation.missing_fields),
          JSON.stringify(validation.inconsistencies),
          savedRecordType,
          savedRecordId,
          doc.id,
          shopId,
        ]
      );
    });

    const updated = (await db.get<Record<string, any>>('SELECT * FROM uploaded_documents WHERE id = ?', [doc.id]))!;
    res.json({ document: formatDocRow(updated), savedRecordType, savedRecordId });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to save confirmed document.' });
  }
});

router.delete('/documents/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const result = await db.run('DELETE FROM uploaded_documents WHERE id = ? AND shop_id = ?', [
      String(req.params.id),
      req.auth!.shopId,
    ]);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
