import React, { useEffect, useState, useCallback } from 'react';
import { ShoppingCart, Plus, Trash2, CheckCircle2, CreditCard, Banknote, Smartphone, Wallet } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatINR, formatDateTime } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/ui/EmptyState';

interface CartLine {
  productId: string;
  productName: string;
  unitPrice: number;
  maxStock: number;
  quantity: number;
}

const PAYMENT_METHODS = [
  { id: 'Cash', label: 'Cash', icon: Banknote },
  { id: 'UPI', label: 'UPI', icon: Smartphone },
  { id: 'Card', label: 'Card', icon: CreditCard },
  { id: 'Credit', label: 'Credit (Udhar)', icon: Wallet },
] as const;

export function SalesPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedProductId, setSelectedProductId] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'UPI' | 'Card' | 'Credit'>('UPI');
  const [customerId, setCustomerId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, custRes, salesRes] = await Promise.all([
        apiFetch('/api/inventory'),
        apiFetch('/api/customers'),
        apiFetch('/api/sales'),
      ]);
      setProducts(invRes.products || []);
      setCustomers(custRes.customers || []);
      setSales(salesRes.sales || []);
      if (invRes.products?.length > 0 && !selectedProductId) {
        const available = invRes.products.find((p: any) => p.quantity > 0);
        if (available) setSelectedProductId(available.id);
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to load sales workspace', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const addProductToCart = () => {
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) return;
    if (prod.quantity <= 0) {
      showToast(`"${prod.name}" is out of stock!`, 'error');
      return;
    }

    setCart((prev) => {
      const existing = prev.find((l) => l.productId === prod.id);
      if (existing) {
        if (existing.quantity + 1 > prod.quantity) {
          showToast(`Only ${prod.quantity} ${prod.unit} available in stock.`, 'error');
          return prev;
        }
        return prev.map((l) => (l.productId === prod.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          unitPrice: prod.selling_price,
          maxStock: prod.quantity,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((l) => l.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((l) => {
        if (l.productId !== productId) return l;
        if (qty > l.maxStock) {
          showToast(`Insufficient stock! Max available: ${l.maxStock}.`, 'error');
          return l;
        }
        return { ...l, quantity: qty };
      })
    );
  };

  const subtotal = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const discNum = Math.max(0, Number(discount || 0));
  const grandTotal = Math.max(0, subtotal - discNum);

  const handleCompleteSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      showToast('Add at least one product to record a sale.', 'error');
      return;
    }
    if (paymentMethod === 'Credit' && !customerId) {
      showToast('Select a customer for Credit (Udhar) sale.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((c) => ({ productId: c.productId, quantity: c.quantity, unitPrice: c.unitPrice })),
          discount: discNum,
          paymentMethod,
          customerId: customerId || undefined,
          notes,
        }),
      });
      showToast('Sale recorded! Inventory & analytics updated automatically.', 'success');
      setCart([]);
      setDiscount('0');
      setNotes('');
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Failed to complete sale', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#20202A]">Sales & Billing</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Create sales with automatic inventory deduction, stock guards, and Udhar credit updates.
        </p>
      </div>

      {/* New Sale POS Card */}
      <form onSubmit={handleCompleteSale} className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#20202A] flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-[#7047E8]" />
            New Sale Entry
          </h2>
          <span className="text-xs font-semibold text-slate-400">Stock is validated & deducted live</span>
        </div>

        {/* Product Picker */}
        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50/50 outline-none focus:border-[#7047E8]"
          >
            <option value="">Select a product...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id} disabled={p.quantity <= 0}>
                {p.name} — {formatINR(p.selling_price)} ({p.quantity} {p.unit} left)
                {p.quantity <= 0 ? ' [OUT OF STOCK]' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={addProductToCart}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#37216B] hover:bg-[#2a1854] text-white text-sm font-bold"
          >
            <Plus className="w-4 h-4" />
            Add Item
          </button>
        </div>

        {/* Cart Items */}
        {cart.length > 0 && (
          <div className="rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Price</th>
                  <th className="py-2.5 px-4">Qty (Max)</th>
                  <th className="py-2.5 px-4">Line Total</th>
                  <th className="py-2.5 px-4 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cart.map((item) => (
                  <tr key={item.productId}>
                    <td className="py-2.5 px-4 font-semibold text-[#20202A]">{item.productName}</td>
                    <td className="py-2.5 px-4">{formatINR(item.unitPrice, 2)}</td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          max={item.maxStock}
                          step="1"
                          value={item.quantity}
                          onChange={(e) => updateCartQty(item.productId, Number(e.target.value))}
                          className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm font-bold"
                        />
                        <span className="text-xs text-slate-400">/ {item.maxStock}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-bold text-[#7047E8]">
                      {formatINR(item.unitPrice * item.quantity, 2)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, 0)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Payment Method & Customer & Totals */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2">
          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase text-slate-500">Payment Method</label>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const active = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all ${
                      active
                        ? 'bg-[#7047E8] border-[#7047E8] text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {pm.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase text-slate-500">
              Customer {paymentMethod === 'Credit' ? '(Required for Udhar)' : '(Optional)'}
            </label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              required={paymentMethod === 'Credit'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white outline-none"
            >
              <option value="">Walk-in Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.pending_udhar > 0 ? `(Udhar: ${formatINR(c.pending_udhar)})` : ''}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional sale note..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none"
            />
          </div>

          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/70 space-y-2.5">
            <div className="flex justify-between text-sm text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold">{formatINR(subtotal, 2)}</span>
            </div>
            <div className="flex items-center justify-between text-sm text-slate-600">
              <span>Discount (₹)</span>
              <input
                type="number"
                min="0"
                step="1"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-24 text-right px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold"
              />
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between items-center">
              <span className="text-sm font-bold text-[#20202A]">Grand Total</span>
              <span className="text-xl font-extrabold text-[#7047E8]">{formatINR(grandTotal, 2)}</span>
            </div>
            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full mt-2 py-3 rounded-xl bg-gradient-to-r from-[#7047E8] to-[#5B35D5] text-white text-sm font-bold shadow-glow flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Recording Sale...' : 'Complete Sale'}
            </button>
          </div>
        </div>
      </form>

      {/* Sales History */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#20202A]">Recent Sales Transactions</h2>
        {!loading && sales.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="No sales recorded yet"
            description="Select products above to record your first sale and automatically update stock."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3.5 px-4">Date & Time</th>
                    <th className="py-3.5 px-4">Items Sold</th>
                    <th className="py-3.5 px-4">Customer</th>
                    <th className="py-3.5 px-4">Payment</th>
                    <th className="py-3.5 px-4">Discount</th>
                    <th className="py-3.5 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/50">
                      <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(s.sold_at)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          {(s.items || []).map((it: any) => (
                            <p key={it.id} className="text-xs font-medium text-[#20202A]">
                              {it.product_name} × {it.quantity}
                            </p>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                        {s.customer_name || 'Walk-in'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            s.payment_method === 'Credit'
                              ? 'bg-rose-50 text-rose-700'
                              : s.payment_method === 'UPI'
                                ? 'bg-[#7047E8]/10 text-[#7047E8]'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {s.payment_method}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500">{formatINR(s.discount)}</td>
                      <td className="py-3.5 px-4 text-right font-extrabold text-[#20202A]">
                        {formatINR(s.total_amount, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
