import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createWorker } from 'tesseract.js';
import type { DbClient } from '../db/client.js';

export interface ExtractedInvoiceItem {
  product_name: string;
  quantity: number | null;
  unit_price: number | null;
  total: number | null;
}

export interface ExtractedInvoiceData {
  invoice_number: string | null;
  invoice_date: string | null;
  seller_name: string | null;
  buyer_name: string | null;
  items: ExtractedInvoiceItem[];
  tax: number | null;
  subtotal: number | null;
  grand_total: number | null;
  payment_status: string | null;
  document_category?: 'Purchase Invoice' | 'Expense Receipt' | 'Sales Invoice' | null;
}

export interface InvoiceValidationResult {
  validation_status: 'green' | 'yellow' | 'red';
  missing_fields: string[];
  inconsistencies: string[];
}

export async function extractTextFromDocument(filePath: string, mimeType: string): Promise<string> {
  const ext = path.extname(filePath).toLowerCase();

  if (mimeType === 'application/pdf' || ext === '.pdf') {
    const buffer = fs.readFileSync(filePath);
    // Use pdf-parse internal lib entry to avoid pdf-parse's index.js test-file quirk in ESM
    const pdfModule = (await import('pdf-parse/lib/pdf-parse.js')) as any;
    const pdfParse = pdfModule.default || pdfModule;
    const parsed = await pdfParse(buffer);
    return (parsed.text || '').trim();
  }

  // Image OCR via Tesseract.js using local offline traineddata when available
  const localLangPath = path.resolve(process.cwd(), 'node_modules/@tesseract.js-data/eng/4.0.0');
  const cacheDir = path.join(os.tmpdir(), 'vyaparmantra-tesscache');
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

  const workerOptions: Record<string, any> = {
    cachePath: cacheDir,
    errorHandler: () => {},
  };
  if (fs.existsSync(localLangPath)) {
    workerOptions.langPath = localLangPath;
  }

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    worker = await Promise.race([
      createWorker('eng', 1, workerOptions),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('OCR init timeout')), 10000)),
    ]);
    const result = await Promise.race([
      worker.recognize(filePath),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('OCR timeout')), 10000)),
    ]);
    return (result.data.text || '').trim();
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
}

export async function validateExtractedInvoice(
  data: ExtractedInvoiceData,
  db: DbClient,
  shopId: string,
  excludeDocId?: string
): Promise<InvoiceValidationResult> {
  const missing: string[] = [];
  const inconsistencies: string[] = [];

  if (!data.invoice_number || !String(data.invoice_number).trim()) {
    missing.push('Invoice Number');
  }
  if (!data.invoice_date || !String(data.invoice_date).trim()) {
    missing.push('Invoice Date');
  }
  if (!data.seller_name || !String(data.seller_name).trim()) {
    missing.push('Seller Name');
  }
  if (!Array.isArray(data.items) || data.items.length === 0) {
    missing.push('Product Line Items');
  } else {
    data.items.forEach((item, idx) => {
      if (!item.product_name || !item.product_name.trim()) {
        missing.push(`Item #${idx + 1} Product Name`);
      }
      if (item.quantity === null || item.quantity === undefined || Number(item.quantity) <= 0) {
        missing.push(`Item #${idx + 1} Quantity`);
      }
      if (item.unit_price === null || item.unit_price === undefined || Number(item.unit_price) < 0) {
        missing.push(`Item #${idx + 1} Unit Price`);
      }
      if (
        item.quantity !== null &&
        item.unit_price !== null &&
        item.total !== null &&
        Math.abs(Number(item.quantity) * Number(item.unit_price) - Number(item.total)) > 1.5
      ) {
        inconsistencies.push(
          `Line item "${item.product_name || idx + 1}" calculation mismatch: ${item.quantity} × ₹${item.unit_price} ≠ ₹${item.total}.`
        );
      }
    });
  }

  if (data.grand_total === null || data.grand_total === undefined || Number(data.grand_total) <= 0) {
    missing.push('Grand Total Amount');
  }
  if (data.tax === null || data.tax === undefined) {
    missing.push('Tax / GST Information');
  }

  // Math consistency check: subtotal vs sum of items
  if (Array.isArray(data.items) && data.items.length > 0 && data.subtotal !== null && data.subtotal !== undefined) {
    const itemsSum = data.items.reduce((acc, it) => {
      const line =
        it.total !== null && it.total !== undefined
          ? Number(it.total)
          : Number(it.quantity || 0) * Number(it.unit_price || 0);
      return acc + line;
    }, 0);
    if (itemsSum > 0 && Math.abs(itemsSum - Number(data.subtotal)) > 2) {
      inconsistencies.push(
        `Items sum (₹${itemsSum.toFixed(2)}) does not match extracted Subtotal (₹${Number(data.subtotal).toFixed(2)}).`
      );
    }
  }

  // Subtotal + Tax vs Grand Total
  if (
    data.subtotal !== null &&
    data.subtotal !== undefined &&
    data.grand_total !== null &&
    data.grand_total !== undefined
  ) {
    const taxVal = Number(data.tax || 0);
    const expectedGrand = Number(data.subtotal) + taxVal;
    if (Math.abs(expectedGrand - Number(data.grand_total)) > 2) {
      inconsistencies.push(
        `Subtotal (₹${Number(data.subtotal).toFixed(2)}) + Tax (₹${taxVal.toFixed(2)}) = ₹${expectedGrand.toFixed(2)}, which differs from Grand Total (₹${Number(data.grand_total).toFixed(2)}).`
      );
    }
  }

  // Duplicate invoice detection
  if (data.invoice_number && String(data.invoice_number).trim()) {
    const invNum = String(data.invoice_number).trim();
    const existingInv = await db.get(
      'SELECT id FROM invoices WHERE shop_id = ? AND LOWER(invoice_number) = LOWER(?)',
      [shopId, invNum]
    );
    if (existingInv) {
      inconsistencies.push(`Duplicate Invoice Number "${invNum}" already exists in your Invoices table.`);
    }

    const existingDocs = await db.all<{ id: string; extracted_json: string | null }>(
      'SELECT id, extracted_json FROM uploaded_documents WHERE shop_id = ?',
      [shopId]
    );

    for (const d of existingDocs) {
      if (excludeDocId && d.id === excludeDocId) continue;
      if (!d.extracted_json) continue;
      try {
        const parsed = JSON.parse(d.extracted_json);
        if (parsed.invoice_number && String(parsed.invoice_number).trim().toLowerCase() === invNum.toLowerCase()) {
          inconsistencies.push(`Duplicate Invoice Number "${invNum}" was already uploaded previously.`);
          break;
        }
      } catch {
        // ignore parse errors
      }
    }
  }

  let validation_status: 'green' | 'yellow' | 'red' = 'green';
  if (inconsistencies.length > 0) {
    validation_status = 'red';
  } else if (missing.length > 0) {
    validation_status = 'yellow';
  }

  return {
    validation_status,
    missing_fields: missing,
    inconsistencies,
  };
}
