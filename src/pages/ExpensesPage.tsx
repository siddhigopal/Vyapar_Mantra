import React, { useEffect, useState, useCallback } from 'react';
import { ReceiptIndianRupee, Plus, Edit3, Trash2, Paperclip, Eye } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiFetch, getStoredToken } from '../lib/api';
import { formatINR, formatDate } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

const CATEGORIES = ['Rent', 'Electricity', 'Transportation', 'Salary', 'Stock Purchase', 'Maintenance', 'Other'];

export function ExpensesPage() {
  const { showToast } = useToast();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [monthly, setMonthly] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    category: 'Stock Purchase',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Cash',
    description: '',
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = categoryFilter ? `?category=${encodeURIComponent(categoryFilter)}` : '';
      const res = await apiFetch(`/api/expenses${qs}`);
      setExpenses(res.expenses || []);
      setSummary(res.summary);
      setMonthly(res.monthly || []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load expenses', 'error');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      category: 'Stock Purchase',
      amount: '',
      expenseDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Cash',
      description: '',
    });
    setReceiptFile(null);
    setModalOpen(true);
  };

  const openEdit = (exp: any) => {
    setEditing(exp);
    setForm({
      category: exp.category,
      amount: String(exp.amount),
      expenseDate: exp.expense_date,
      paymentMethod: exp.payment_method,
      description: exp.description || '',
    });
    setReceiptFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('category', form.category);
      fd.append('amount', form.amount);
      fd.append('expenseDate', form.expenseDate);
      fd.append('paymentMethod', form.paymentMethod);
      fd.append('description', form.description);
      if (receiptFile) {
        fd.append('receipt', receiptFile);
      }

      if (editing) {
        await apiFetch(`/api/expenses/${editing.id}`, { method: 'PUT', body: fd });
        showToast('Expense updated', 'success');
      } else {
        await apiFetch('/api/expenses', { method: 'POST', body: fd });
        showToast('Expense recorded', 'success');
      }
      setModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save expense', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this expense record?')) return;
    try {
      await apiFetch(`/api/expenses/${id}`, { method: 'DELETE' });
      showToast('Expense deleted', 'success');
      loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete expense', 'error');
    }
  };

  const openReceipt = async (id: string) => {
    try {
      const token = getStoredToken();
      const res = await fetch(`/api/expenses/${id}/receipt`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Receipt not found');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      showToast(err?.message || 'Unable to open receipt', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#20202A]">Expense Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track shop rent, electricity, transport, salaries, and stock purchases with receipt storage.
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7047E8] hover:bg-[#5E37D6] text-white text-sm font-bold shadow-glow"
        >
          <Plus className="w-4 h-4" />
          Add Expense
        </button>
      </div>

      {/* Analytics + Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-card space-y-4">
          <div>
            <p className="text-xs font-bold uppercase text-slate-400">Total Filtered Expenses</p>
            <p className="text-3xl font-extrabold text-[#20202A] mt-1">
              {formatINR(summary?.totalExpenses || 0, 2)}
            </p>
            <p className="text-xs text-slate-500 mt-1">{summary?.expenseCount || 0} recorded entries</p>
          </div>
          <div className="space-y-2 pt-2 border-t border-slate-100">
            {(summary?.byCategory || []).slice(0, 4).map((c: any) => (
              <div key={c.category} className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">{c.category}</span>
                <span className="font-bold text-[#20202A]">{formatINR(c.amount)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-100 shadow-card">
          <h3 className="text-sm font-bold text-[#20202A] mb-3">Monthly Expense Trend</h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(val: any) => formatINR(Number(val))} />
                <Bar dataKey="total" name="Expenses" fill="#7047E8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setCategoryFilter('')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
            categoryFilter === '' ? 'bg-[#7047E8] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          All Categories
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
              categoryFilter === cat ? 'bg-[#7047E8] text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Expenses Table */}
      {!loading && expenses.length === 0 ? (
        <EmptyState
          icon={ReceiptIndianRupee}
          title="No expenses found"
          description="Record shop bills, rent, salaries, or supplier purchases to monitor your net profit accurately."
          actionLabel="Add Expense"
          onAction={openAdd}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Description</th>
                  <th className="py-3.5 px-4">Method</th>
                  <th className="py-3.5 px-4">Receipt</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/50">
                    <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(exp.expense_date)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded-full bg-[#7047E8]/10 text-[#7047E8] text-xs font-bold">
                        {exp.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {exp.description ? (
                        exp.description
                      ) : (
                        <span className="text-amber-600 italic font-medium">Missing description</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-600">{exp.payment_method}</td>
                    <td className="py-3.5 px-4">
                      {exp.receipt_path ? (
                        <button
                          onClick={() => openReceipt(exp.id)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#7047E8] hover:underline"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-[#20202A]">
                      {formatINR(exp.amount, 2)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEdit(exp)}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#7047E8] hover:bg-[#7047E8]/10"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(exp.id)}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Expense' : 'Add New Expense'}
        subtitle="Expenses feed directly into Profit & Loss and AI Expense Intelligence"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Amount (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Date</label>
              <input
                type="date"
                required
                value={form.expenseDate}
                onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Payment Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="e.g. Monthly shop electricity bill"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Upload Receipt (Optional)</label>
            <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-slate-300 cursor-pointer hover:bg-slate-50 text-xs text-slate-600">
              <Paperclip className="w-4 h-4 text-[#7047E8]" />
              <span>{receiptFile ? receiptFile.name : 'Choose JPG, PNG, or PDF receipt...'}</span>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#7047E8] text-white text-sm font-bold shadow-glow"
            >
              {editing ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
