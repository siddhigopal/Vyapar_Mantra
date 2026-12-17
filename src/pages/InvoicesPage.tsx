import React, { useEffect, useState, useCallback } from 'react';
import { FileText, Plus, Printer, Download, Trash2, Eye } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { apiFetch } from '../lib/api';
import { formatINR, formatDate } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

interface InvoiceLine {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export function InvoicesPage() {
  const { showToast } = useToast();
  const { shop } = useAuth();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Create invoice modal
  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [gstRate, setGstRate] = useState('5');
  const [discount, setDiscount] = useState('0');
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Pending' | 'Partial'>('Paid');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [deductStock, setDeductStock] = useState(false);
  const [lines, setLines] = useState<InvoiceLine[]>([
    { productId: '', productName: '', quantity: 1, unitPrice: 0 },
  ]);

  // Preview modal
  const [previewInv, setPreviewInv] = useState<any>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, prodRes, custRes] = await Promise.all([
        apiFetch('/api/invoices'),
        apiFetch('/api/inventory'),
        apiFetch('/api/customers'),
      ]);
      setInvoices(invRes.invoices || []);
      setProducts(prodRes.products || []);
      setCustomers(custRes.customers || []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load invoices', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSelectCustomer = (id: string) => {
    setCustomerId(id);
    const cust = customers.find((c) => c.id === id);
    if (cust) {
      setCustomerName(cust.name);
      setCustomerPhone(cust.phone || '');
      setCustomerAddress(cust.address || '');
    }
  };

  const handleSelectProduct = (idx: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              productId: prodId,
              productName: prod ? prod.name : l.productName,
              unitPrice: prod ? prod.selling_price : l.unitPrice,
            }
          : l
      )
    );
  };

  const subtotal = lines.reduce((acc, l) => acc + l.quantity * l.unitPrice, 0);
  const discNum = Math.max(0, Number(discount || 0));
  const gstNum = Math.max(0, Number(gstRate || 0));
  const taxAmount = Math.max(0, ((subtotal - discNum) * gstNum) / 100);
  const grandTotal = Math.max(0, subtotal - discNum + taxAmount);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customerId || undefined,
          customerName,
          customerPhone,
          customerAddress,
          items: lines.map((l) => ({
            productId: l.productId || undefined,
            productName: l.productName,
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice),
          })),
          discount: discNum,
          gstRate: gstNum,
          paymentStatus,
          paymentMethod,
          deductStock,
        }),
      });
      showToast(`Invoice ${res.invoice.invoice_number} created!`, 'success');
      setCreateOpen(false);
      setPreviewInv(res.invoice);
      loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Failed to create invoice', 'error');
    }
  };

  const downloadPdf = (inv: any) => {
    const doc = new jsPDF();
    doc.setFillColor(55, 33, 107);
    doc.rect(0, 0, 210, 36, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text(shop?.name || 'VyaparMantra Shop', 14, 16);
    doc.setFontSize(10);
    doc.text(`TAX INVOICE • ${inv.invoice_number}`, 14, 24);
    if (shop?.gstin) doc.text(`GSTIN: ${shop.gstin}`, 14, 30);

    doc.setTextColor(32, 32, 42);
    doc.setFontSize(11);
    doc.text(`Billed To: ${inv.customer_name}`, 14, 48);
    if (inv.customer_phone) doc.text(`Phone: ${inv.customer_phone}`, 14, 54);
    if (inv.customer_address) doc.text(`Address: ${inv.customer_address}`, 14, 60);

    doc.text(`Date: ${formatDate(inv.issued_at)}`, 145, 48);
    doc.text(`Status: ${inv.payment_status}`, 145, 54);
    doc.text(`Method: ${inv.payment_method}`, 145, 60);

    let y = 74;
    doc.setFillColor(246, 247, 251);
    doc.rect(14, y - 6, 182, 9, 'F');
    doc.setFontSize(10);
    doc.text('Item', 16, y);
    doc.text('Qty', 118, y);
    doc.text('Rate', 142, y);
    doc.text('Total', 172, y);
    y += 8;

    for (const item of inv.items || []) {
      doc.text(String(item.product_name).slice(0, 44), 16, y);
      doc.text(String(item.quantity), 118, y);
      doc.text(`Rs.${Number(item.unit_price).toFixed(2)}`, 142, y);
      doc.text(`Rs.${Number(item.line_total).toFixed(2)}`, 172, y);
      y += 7;
    }

    y += 6;
    doc.line(120, y, 196, y);
    y += 7;
    doc.text(`Subtotal: Rs.${Number(inv.subtotal).toFixed(2)}`, 135, y);
    y += 6;
    doc.text(`Discount: -Rs.${Number(inv.discount).toFixed(2)}`, 135, y);
    y += 6;
    doc.text(`GST (${inv.gst_rate}%): Rs.${Number(inv.tax_amount).toFixed(2)}`, 135, y);
    y += 8;
    doc.setFontSize(12);
    doc.text(`Grand Total: Rs.${Number(inv.grand_total).toFixed(2)}`, 135, y);

    doc.save(`${inv.invoice_number}.pdf`);
    showToast(`Downloaded ${inv.invoice_number}.pdf`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#20202A]">Invoices & GST Billing</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create validated GST bills, download PDF invoices, and print receipts.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7047E8] hover:bg-[#5E37D6] text-white text-sm font-bold shadow-glow"
        >
          <Plus className="w-4 h-4" />
          Create Invoice
        </button>
      </div>

      {/* Invoice History */}
      {!loading && invoices.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No invoices generated yet"
          description="Create professional GST-ready bills for your customers and download them as PDFs."
          actionLabel="Create First Invoice"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="no-print bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Invoice #</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">GST</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Grand Total</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/50">
                    <td className="py-3.5 px-4 font-bold text-[#7047E8]">{inv.invoice_number}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#20202A]">{inv.customer_name}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">{formatDate(inv.issued_at)}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {inv.gst_rate}% ({formatINR(inv.tax_amount, 2)})
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          inv.payment_status === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : inv.payment_status === 'Pending'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {inv.payment_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold">{formatINR(inv.grand_total, 2)}</td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          onClick={() => setPreviewInv(inv)}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#7047E8] hover:bg-[#7047E8]/10"
                          title="View & Print"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => downloadPdf(inv)}
                          className="p-2 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate GST Invoice"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Saved Customer (Optional)</label>
              <select
                value={customerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              >
                <option value="">Enter manually / Walk-in</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone || 'No phone'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Customer Name</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer / Business Name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Phone</label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Address</label>
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase text-slate-500">Line Items</label>
              <button
                type="button"
                onClick={() => setLines([...lines, { productId: '', productName: '', quantity: 1, unitPrice: 0 }])}
                className="text-xs font-bold text-[#7047E8] hover:underline"
              >
                + Add Line Item
              </button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={line.productId}
                  onChange={(e) => handleSelectProduct(idx, e.target.value)}
                  className="col-span-12 sm:col-span-4 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                >
                  <option value="">Custom item...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatINR(p.selling_price)})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Item name"
                  value={line.productName}
                  onChange={(e) =>
                    setLines(lines.map((l, i) => (i === idx ? { ...l, productName: e.target.value } : l)))
                  }
                  className="col-span-5 sm:col-span-3 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) =>
                    setLines(lines.map((l, i) => (i === idx ? { ...l, quantity: Number(e.target.value) } : l)))
                  }
                  className="col-span-3 sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  placeholder="Rate"
                  value={line.unitPrice}
                  onChange={(e) =>
                    setLines(lines.map((l, i) => (i === idx ? { ...l, unitPrice: Number(e.target.value) } : l)))
                  }
                  className="col-span-3 sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  disabled={lines.length === 1}
                  onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1.5 text-rose-500 disabled:opacity-30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">GST %</label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              >
                <option value="0">0% (Exempt)</option>
                <option value="5">5% GST</option>
                <option value="12">12% GST</option>
                <option value="18">18% GST</option>
                <option value="28">28% GST</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Discount (₹)</label>
              <input
                type="number"
                min="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Status</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              >
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Partial">Partial</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Credit">Credit</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={deductStock}
              onChange={(e) => setDeductStock(e.target.checked)}
              className="rounded text-[#7047E8]"
            />
            Automatically deduct inventory stock for selected catalog products
          </label>

          <div className="bg-slate-50 rounded-xl p-4 flex flex-wrap justify-between items-center gap-3">
            <div className="text-xs text-slate-600 space-y-0.5">
              <p>Subtotal: {formatINR(subtotal, 2)} | GST ({gstNum}%): {formatINR(taxAmount, 2)}</p>
              <p className="text-base font-extrabold text-[#20202A]">Grand Total: {formatINR(grandTotal, 2)}</p>
            </div>
            <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#7047E8] text-white text-sm font-bold shadow-glow">
              Save & Generate Invoice
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Invoice Preview Modal */}
      <Modal
        open={Boolean(previewInv)}
        onClose={() => setPreviewInv(null)}
        title={`Invoice ${previewInv?.invoice_number || ''}`}
        maxWidth="max-w-2xl"
      >
        {previewInv && (
          <div className="space-y-5">
            <div className="border border-slate-200 rounded-2xl p-6 bg-white space-y-5">
              <div className="flex justify-between items-start border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-[#37216B]">{shop?.name || 'VyaparMantra Shop'}</h3>
                  {shop?.address && <p className="text-xs text-slate-500">{shop.address}</p>}
                  {shop?.gstin && <p className="text-xs font-semibold text-slate-600">GSTIN: {shop.gstin}</p>}
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase text-[#7047E8]">Tax Invoice</p>
                  <p className="text-sm font-extrabold">{previewInv.invoice_number}</p>
                  <p className="text-xs text-slate-400">{formatDate(previewInv.issued_at)}</p>
                </div>
              </div>

              <div className="text-xs text-slate-600">
                <p className="font-bold text-[#20202A]">Billed To: {previewInv.customer_name}</p>
                {previewInv.customer_phone && <p>Phone: {previewInv.customer_phone}</p>}
                {previewInv.customer_address && <p>Address: {previewInv.customer_address}</p>}
              </div>

              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 px-2">Item</th>
                    <th className="py-2 px-2 text-right">Qty</th>
                    <th className="py-2 px-2 text-right">Rate</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(previewInv.items || []).map((it: any) => (
                    <tr key={it.id}>
                      <td className="py-2 px-2 font-medium">{it.product_name}</td>
                      <td className="py-2 px-2 text-right">{it.quantity}</td>
                      <td className="py-2 px-2 text-right">{formatINR(it.unit_price, 2)}</td>
                      <td className="py-2 px-2 text-right font-semibold">{formatINR(it.line_total, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-slate-200 pt-3 flex justify-end">
                <div className="w-56 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Subtotal</span>
                    <span>{formatINR(previewInv.subtotal, 2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Discount</span>
                    <span>-{formatINR(previewInv.discount, 2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">GST ({previewInv.gst_rate}%)</span>
                    <span>{formatINR(previewInv.tax_amount, 2)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-extrabold text-[#37216B]">
                    <span>Grand Total</span>
                    <span>{formatINR(previewInv.grand_total, 2)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="no-print flex justify-end gap-2">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-[#20202A]"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
              <button
                onClick={() => downloadPdf(previewInv)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7047E8] text-white text-sm font-bold shadow-glow"
              >
                <Download className="w-4 h-4" /> Download PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
