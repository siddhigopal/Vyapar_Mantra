import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  Plus,
  Search,
  Wallet,
  IndianRupee,
  Edit3,
  MessageSquare,
  History,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatINR, formatDateTime } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

export function CustomersPage() {
  const { showToast } = useToast();
  const { shop } = useAuth();
  const [customers, setCustomers] = useState<any[]>([]);
  const [totalUdhar, setTotalUdhar] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [tab, setTab] = useState<'all' | 'pending'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Add/Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ name: '', phone: '', address: '', openingUdhar: '0', notes: '' });

  // Payment modal
  const [payCustomer, setPayCustomer] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNote, setPayNote] = useState('');

  // History modal
  const [historyData, setHistoryData] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (tab === 'pending') params.set('onlyPending', 'true');
      if (search) params.set('search', search);
      const res = await apiFetch(`/api/customers?${params.toString()}`);
      setCustomers(res.customers || []);
      setTotalUdhar(res.totalPendingUdhar || 0);
      setPendingCount(res.pendingCustomersCount || 0);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load customers', 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, search, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', phone: '', address: '', openingUdhar: '0', notes: '' });
    setFormOpen(true);
  };

  const openEdit = (c: any) => {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone || '',
      address: c.address || '',
      openingUdhar: String(c.pending_udhar),
      notes: c.notes || '',
    });
    setFormOpen(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiFetch(`/api/customers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: form.name,
            phone: form.phone,
            address: form.address,
            notes: form.notes,
          }),
        });
        showToast('Customer updated', 'success');
      } else {
        await apiFetch('/api/customers', {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            openingUdhar: Number(form.openingUdhar || 0),
          }),
        });
        showToast('Customer added', 'success');
      }
      setFormOpen(false);
      loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save customer', 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCustomer) return;
    try {
      await apiFetch(`/api/customers/${payCustomer.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount),
          paymentMethod: payMethod,
          referenceNote: payNote,
        }),
      });
      showToast('Payment recorded & Udhar balance updated!', 'success');
      setPayCustomer(null);
      setPayAmount('');
      setPayNote('');
      loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to record payment', 'error');
    }
  };

  const openHistory = async (customerId: string) => {
    try {
      const res = await apiFetch(`/api/customers/${customerId}`);
      setHistoryData(res);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load customer ledger', 'error');
    }
  };

  const sendReminder = (c: any) => {
    const msg = `Namaste ${c.name} ji, gentle reminder from ${shop?.name || 'our shop'} regarding your pending Udhar balance of ${formatINR(c.pending_udhar, 2)}. Please pay via UPI or Cash at your convenience. Thank you!`;
    navigator.clipboard?.writeText(msg);
    showToast('Payment reminder message copied! Opening WhatsApp...', 'success');
    const cleanPhone = String(c.phone || '').replace(/\D/g, '');
    if (cleanPhone.length >= 10) {
      const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
      window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#20202A]">Customers & Udhar Khata</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track customer credit balances, record Udhar repayments, and send reminders.
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7047E8] hover:bg-[#5E37D6] text-white text-sm font-bold shadow-glow"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {/* Pending Udhar Dashboard Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl bg-gradient-to-br from-[#37216B] to-[#7047E8] text-white p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-purple-200">Total Pending Udhar</p>
            <Wallet className="w-5 h-5 text-[#54D6D0]" />
          </div>
          <p className="text-3xl font-extrabold mt-2">{formatINR(totalUdhar, 2)}</p>
          <p className="text-xs text-purple-200 mt-1">{pendingCount} customer(s) with open balance</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-card flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-slate-400">View Filter</p>
            <div className="flex gap-2 mt-2">
              <button
                onClick={() => setTab('all')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                  tab === 'all' ? 'bg-[#7047E8] text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                All Customers
              </button>
              <button
                onClick={() => setTab('pending')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                  tab === 'pending' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                Pending Udhar ({pendingCount})
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-card flex items-center">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name or phone..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
            />
          </div>
        </div>
      </div>

      {/* Customer Cards / Table */}
      {!loading && customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title={tab === 'pending' ? 'No pending Udhar balances' : 'No customers added yet'}
          description="Add regular shop customers to track credit sales, repayments, and purchase history."
          actionLabel="Add First Customer"
          onAction={openAdd}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Total Purchases</th>
                  <th className="py-3.5 px-4">Total Paid</th>
                  <th className="py-3.5 px-4">Pending Udhar</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/50">
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#20202A]">{c.name}</p>
                      <p className="text-xs text-slate-400">
                        {c.phone || 'No phone'} {c.address ? `• ${c.address}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-600">
                      {formatINR(c.total_purchases, 2)}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-emerald-600">
                      {formatINR(c.total_paid, 2)}
                    </td>
                    <td className="py-3.5 px-4">
                      {Number(c.pending_udhar) > 0 ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-extrabold text-xs">
                          {formatINR(c.pending_udhar, 2)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-xs">
                          <CheckCircle2 className="w-3 h-3" /> Settled
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {Number(c.pending_udhar) > 0 && (
                          <>
                            <button
                              onClick={() => {
                                setPayCustomer(c);
                                setPayAmount(String(c.pending_udhar));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                            >
                              <IndianRupee className="w-3.5 h-3.5" /> Record Payment
                            </button>
                            <button
                              onClick={() => sendReminder(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7047E8]/10 text-[#7047E8] hover:bg-[#7047E8]/20 text-xs font-bold"
                              title="Send WhatsApp / Copy Reminder"
                            >
                              <MessageSquare className="w-3.5 h-3.5" /> Remind
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => openHistory(c.id)}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#7047E8] hover:bg-slate-100"
                          title="View Ledger & History"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(c)}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#7047E8] hover:bg-slate-100"
                          title="Edit Customer"
                        >
                          <Edit3 className="w-4 h-4" />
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

      {/* Add/Edit Customer Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Customer' : 'Add New Customer'}
      >
        <form onSubmit={handleSaveCustomer} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Phone Number</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
            {!editing && (
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Opening Udhar (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.openingUdhar}
                  onChange={(e) => setForm({ ...form, openingUdhar: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
                />
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Address / Area</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
            />
          </div>
          <button type="submit" className="w-full py-3 rounded-xl bg-[#7047E8] text-white text-sm font-bold shadow-glow">
            {editing ? 'Update Customer' : 'Save Customer'}
          </button>
        </form>
      </Modal>

      {/* Record Udhar Payment Modal */}
      <Modal
        open={Boolean(payCustomer)}
        onClose={() => setPayCustomer(null)}
        title={`Record Payment — ${payCustomer?.name || ''}`}
        subtitle={`Current Pending Udhar: ${formatINR(payCustomer?.pending_udhar || 0, 2)}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Amount Received (₹)</label>
            <input
              type="number"
              min="1"
              max={payCustomer?.pending_udhar || undefined}
              step="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold outline-none focus:border-[#7047E8]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Payment Method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
            >
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Note</label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="e.g. GPay settlement"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
            />
          </div>
          <button type="submit" className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold">
            Confirm Payment & Update Balance
          </button>
        </form>
      </Modal>

      {/* Customer Purchase & Payment History Modal */}
      <Modal
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={`Khata Ledger — ${historyData?.customer?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        {historyData && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl">
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">Purchases</p>
                <p className="text-base font-extrabold">{formatINR(historyData.customer.total_purchases, 2)}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">Paid</p>
                <p className="text-base font-extrabold text-emerald-600">
                  {formatINR(historyData.customer.total_paid, 2)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400">Pending Udhar</p>
                <p className="text-base font-extrabold text-rose-600">
                  {formatINR(historyData.customer.pending_udhar, 2)}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Payment Records</h4>
              {historyData.payments.length === 0 ? (
                <p className="text-xs text-slate-400">No payments recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {historyData.payments.map((p: any) => (
                    <div key={p.id} className="flex justify-between items-center text-xs p-2.5 rounded-lg bg-emerald-50/70">
                      <span>
                        {formatDateTime(p.paid_at)} • {p.payment_method} {p.reference_note ? `(${p.reference_note})` : ''}
                      </span>
                      <span className="font-bold text-emerald-700">+{formatINR(p.amount, 2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Sales History</h4>
              {historyData.sales.length === 0 ? (
                <p className="text-xs text-slate-400">No sales linked to this customer.</p>
              ) : (
                <div className="space-y-2">
                  {historyData.sales.map((s: any) => (
                    <div key={s.id} className="flex justify-between items-center text-xs p-2.5 rounded-lg bg-slate-50">
                      <span>
                        {formatDateTime(s.sold_at)} • {s.payment_method}
                      </span>
                      <span className="font-bold">{formatINR(s.total_amount, 2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
