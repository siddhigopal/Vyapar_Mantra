import React, { useEffect, useState, useCallback } from 'react';
import {
  FileScan,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Save,
  Trash2,
  Plus,
} from 'lucide-react';
import { apiFetch, getStoredToken } from '../lib/api';
import { formatINR, formatDateTime } from '../lib/format';
import { useToast } from '../context/ToastContext';

export function AiInvoicePilotPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [aiWarning, setAiWarning] = useState<string | null>(null);

  const [editData, setEditData] = useState<any>(null);
  const [saveAs, setSaveAs] = useState<'expense' | 'invoice'>('expense');
  const [expenseCategory, setExpenseCategory] = useState('Stock Purchase');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [saving, setSaving] = useState(false);

  const loadDocuments = useCallback(async () => {
    try {
      const res = await apiFetch('/api/invoice-pilot/documents');
      setDocuments(res.documents || []);
      if (res.documents?.length > 0 && !selectedDoc) {
        selectDocument(res.documents[0]);
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to load uploaded documents', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const selectDocument = async (doc: any) => {
    setSelectedDoc(doc);
    setEditData(
      doc.extracted_json || {
        invoice_number: '',
        invoice_date: '',
        seller_name: '',
        buyer_name: '',
        items: [],
        tax: 0,
        subtotal: 0,
        grand_total: 0,
        payment_status: 'Paid',
      }
    );

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    try {
      const token = getStoredToken();
      const res = await fetch(`/api/invoice-pilot/documents/${doc.id}/file`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const blob = await res.blob();
        setPreviewUrl(URL.createObjectURL(blob));
      }
    } catch {
      // ignore preview error
    }
  };

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setAiWarning(null);
    try {
      const fd = new FormData();
      fd.append('document', file);
      const res = await apiFetch('/api/invoice-pilot/upload', { method: 'POST', body: fd });
      if (res.aiWarning) {
        setAiWarning(res.aiWarning);
      }
      showToast('Document processed via OCR & validation!', 'success');
      await loadDocuments();
      selectDocument(res.document);
    } catch (err: any) {
      showToast(err?.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleRevalidate = async () => {
    if (!selectedDoc || !editData) return;
    try {
      const res = await apiFetch(`/api/invoice-pilot/documents/${selectedDoc.id}`, {
        method: 'PUT',
        body: JSON.stringify({ extractedData: editData }),
      });
      setSelectedDoc(res.document);
      setDocuments((prev) => prev.map((d) => (d.id === res.document.id ? res.document : d)));
      showToast('Validation checks refreshed!', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Re-validation failed', 'error');
    }
  };

  const handleConfirmAndSave = async () => {
    if (!selectedDoc || !editData) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/api/invoice-pilot/documents/${selectedDoc.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          extractedData: editData,
          saveAs,
          expenseCategory,
          paymentMethod,
        }),
      });
      setSelectedDoc(res.document);
      setDocuments((prev) => prev.map((d) => (d.id === res.document.id ? res.document : d)));
      showToast(`Verified & saved as ${res.savedRecordType}!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save confirmed record', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadReport = () => {
    if (!selectedDoc) return;
    const report = {
      fileName: selectedDoc.file_name,
      uploadedAt: selectedDoc.created_at,
      verified: selectedDoc.verified,
      validationStatus: selectedDoc.validation_status,
      missingFields: selectedDoc.missing_fields,
      inconsistencies: selectedDoc.inconsistencies,
      extractedData: editData,
      ocrText: selectedDoc.ocr_text,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-pilot-report-${selectedDoc.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusBadge = (status: string) => {
    if (status === 'green')
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" /> Complete
        </span>
      );
    if (status === 'red')
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-bold">
          <XCircle className="w-3.5 h-3.5" /> Inconsistency / Error
        </span>
      );
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-bold">
        <AlertTriangle className="w-3.5 h-3.5" /> Missing Info
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#20202A]">AI Invoice Pilot</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Upload PDF invoices or JPG/PNG receipts for real OCR text extraction, AI structuring, missing field checks, and human-verified saving.
        </p>
      </div>

      {/* Upload Dropzone */}
      <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-[#7047E8]/35 bg-white hover:bg-[#7047E8]/5 p-7 text-center transition-colors shadow-card">
        <input
          type="file"
          accept=".pdf,image/jpeg,image/png,image/webp"
          disabled={uploading}
          onChange={(e) => handleUpload(e.target.files?.[0] || null)}
          className="hidden"
        />
        <div className="w-12 h-12 rounded-2xl bg-[#7047E8]/10 text-[#7047E8] flex items-center justify-center mx-auto mb-3">
          <UploadCloud className={`w-6 h-6 ${uploading ? 'animate-bounce' : ''}`} />
        </div>
        <p className="text-sm font-bold text-[#20202A]">
          {uploading ? 'Running OCR & AI Extraction...' : 'Click to upload PDF invoice, JPG receipt, or PNG bill'}
        </p>
        <p className="text-xs text-slate-400 mt-1">
          Supports purchase invoices &amp; expense receipts up to 10MB • Never marked verified until you confirm
        </p>
      </label>

      {aiWarning && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-900">
          {aiWarning}
        </div>
      )}

      {/* Workspace Grid: History + Preview + Review Editor */}
      {documents.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Document List */}
          <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-100 shadow-card p-4 space-y-2 max-h-[680px] overflow-y-auto">
            <h3 className="text-xs font-bold uppercase text-slate-400 px-1 mb-2">Uploaded Documents</h3>
            {documents.map((doc) => (
              <button
                key={doc.id}
                onClick={() => selectDocument(doc)}
                className={`w-full text-left p-3 rounded-xl border transition-all ${
                  selectedDoc?.id === doc.id
                    ? 'border-[#7047E8] bg-[#7047E8]/5'
                    : 'border-slate-100 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-[#20202A] truncate">{doc.file_name}</p>
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${
                      doc.validation_status === 'green'
                        ? 'bg-emerald-500'
                        : doc.validation_status === 'red'
                          ? 'bg-rose-500'
                          : 'bg-amber-500'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(doc.created_at)}</p>
                <p className="text-[10px] font-bold mt-1 text-slate-500">
                  {doc.verified ? '✓ Verified & Saved' : 'Pending Review'}
                </p>
              </button>
            ))}
          </div>

          {/* Document Preview & OCR */}
          {selectedDoc && (
            <div className="xl:col-span-4 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#20202A] flex items-center gap-1.5">
                    <FileScan className="w-4 h-4 text-[#7047E8]" /> Document Preview
                  </h3>
                  {statusBadge(selectedDoc.validation_status)}
                </div>
                <div className="h-72 rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center border border-slate-200">
                  {previewUrl ? (
                    selectedDoc.file_type === 'application/pdf' ? (
                      <iframe src={previewUrl} title="Invoice Preview" className="w-full h-full" />
                    ) : (
                      <img src={previewUrl} alt={selectedDoc.file_name} className="max-h-full max-w-full object-contain" />
                    )
                  ) : (
                    <span className="text-xs text-slate-400">Loading preview...</span>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-4">
                <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">Extracted OCR Text</h4>
                <pre className="text-[11px] text-slate-600 bg-slate-50 rounded-xl p-3 max-h-48 overflow-y-auto whitespace-pre-wrap font-mono">
                  {selectedDoc.ocr_text || '(No embedded text detected)'}
                </pre>
              </div>
            </div>
          )}

          {/* Review & Edit Extracted Fields */}
          {selectedDoc && editData && (
            <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-100 shadow-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#20202A]">Review &amp; Verify Extracted Data</h3>
                  <p className="text-xs text-slate-400">
                    {selectedDoc.verified
                      ? `Confirmed & saved to ${selectedDoc.saved_record_type}`
                      : 'Edit any field below and confirm to save'}
                  </p>
                </div>
                <button
                  onClick={handleDownloadReport}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> Report
                </button>
              </div>

              {/* Validation Issues */}
              {(selectedDoc.inconsistencies?.length > 0 || selectedDoc.missing_fields?.length > 0) && (
                <div className="space-y-2">
                  {selectedDoc.inconsistencies?.map((inc: string, i: number) => (
                    <div key={i} className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
                      Red Flag: {inc}
                    </div>
                  ))}
                  {selectedDoc.missing_fields?.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 font-medium">
                      Missing Fields: {selectedDoc.missing_fields.join(', ')}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={editData.invoice_number || ''}
                    onChange={(e) => setEditData({ ...editData, invoice_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Invoice Date</label>
                  <input
                    type="date"
                    value={editData.invoice_date ? String(editData.invoice_date).slice(0, 10) : ''}
                    onChange={(e) => setEditData({ ...editData, invoice_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Seller Name</label>
                  <input
                    type="text"
                    value={editData.seller_name || ''}
                    onChange={(e) => setEditData({ ...editData, seller_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Buyer Name</label>
                  <input
                    type="text"
                    value={editData.buyer_name || ''}
                    onChange={(e) => setEditData({ ...editData, buyer_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              {/* Line items */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-500">Extracted Line Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditData({
                        ...editData,
                        items: [...(editData.items || []), { product_name: '', quantity: 1, unit_price: 0, total: 0 }],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#7047E8]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Item
                  </button>
                </div>
                {(editData.items || []).map((it: any, idx: number) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center text-xs">
                    <input
                      type="text"
                      placeholder="Product"
                      value={it.product_name || ''}
                      onChange={(e) => {
                        const next = [...editData.items];
                        next[idx] = { ...next[idx], product_name: e.target.value };
                        setEditData({ ...editData, items: next });
                      }}
                      className="col-span-5 px-2 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      type="number"
                      placeholder="Qty"
                      value={it.quantity ?? ''}
                      onChange={(e) => {
                        const next = [...editData.items];
                        next[idx] = { ...next[idx], quantity: Number(e.target.value) };
                        setEditData({ ...editData, items: next });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      type="number"
                      placeholder="Rate"
                      value={it.unit_price ?? ''}
                      onChange={(e) => {
                        const next = [...editData.items];
                        next[idx] = { ...next[idx], unit_price: Number(e.target.value) };
                        setEditData({ ...editData, items: next });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      type="number"
                      placeholder="Total"
                      value={it.total ?? ''}
                      onChange={(e) => {
                        const next = [...editData.items];
                        next[idx] = { ...next[idx], total: Number(e.target.value) };
                        setEditData({ ...editData, items: next });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditData({
                          ...editData,
                          items: editData.items.filter((_: any, i: number) => i !== idx),
                        })
                      }
                      className="col-span-1 text-rose-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Subtotal (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editData.subtotal ?? ''}
                    onChange={(e) => setEditData({ ...editData, subtotal: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Tax / GST (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editData.tax ?? ''}
                    onChange={(e) => setEditData({ ...editData, tax: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Grand Total (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editData.grand_total ?? ''}
                    onChange={(e) => setEditData({ ...editData, grand_total: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 font-bold"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Save Record As</label>
                  <select
                    value={saveAs}
                    onChange={(e) => setSaveAs(e.target.value as any)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                  >
                    <option value="expense">Shop Expense</option>
                    <option value="invoice">Invoice Record</option>
                  </select>
                </div>
                {saveAs === 'expense' ? (
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Expense Category</label>
                    <select
                      value={expenseCategory}
                      onChange={(e) => setExpenseCategory(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                    >
                      <option value="Stock Purchase">Stock Purchase</option>
                      <option value="Electricity">Electricity</option>
                      <option value="Rent">Rent</option>
                      <option value="Transportation">Transportation</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Credit">Credit</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleRevalidate}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Re-validate
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleConfirmAndSave}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7047E8] to-[#5B35D5] text-white text-xs sm:text-sm font-bold shadow-glow disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : selectedDoc.verified ? 'Re-confirm & Save' : 'Confirm & Save Verified Record'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
