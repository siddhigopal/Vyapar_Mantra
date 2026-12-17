import React, { useEffect, useState, useCallback } from 'react';
import {
  Package,
  Plus,
  Search,
  Edit3,
  Trash2,
  AlertTriangle,
  Truck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

const UNITS = ['pcs', 'kg', 'g', 'litre', 'ml', 'pkt', 'bag', 'box', 'jar', 'bottle', 'dozen'];

export function InventoryPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [restockSuggestions, setRestockSuggestions] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Product modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    categoryId: '',
    supplierId: '',
    unit: 'pcs',
    purchasePrice: '',
    sellingPrice: '',
    gstRate: '0',
    quantity: '',
    minStockLevel: '5',
  });

  // Category / Supplier quick modals
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supForm, setSupForm] = useState({ name: '', phone: '', address: '', gstin: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (categoryFilter) params.set('category', categoryFilter);
      if (statusFilter) params.set('status', statusFilter);

      const [invRes, catRes, supRes] = await Promise.all([
        apiFetch(`/api/inventory?${params.toString()}`),
        apiFetch('/api/inventory/categories'),
        apiFetch('/api/inventory/suppliers'),
      ]);
      setProducts(invRes.products || []);
      setSummary(invRes.summary);
      setRestockSuggestions(invRes.restockSuggestions || []);
      setCategories(catRes.categories || []);
      setSuppliers(supRes.suppliers || []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load inventory', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddProduct = () => {
    setEditing(null);
    setForm({
      name: '',
      sku: '',
      categoryId: categories[0]?.id || '',
      supplierId: suppliers[0]?.id || '',
      unit: 'pcs',
      purchasePrice: '',
      sellingPrice: '',
      gstRate: '0',
      quantity: '',
      minStockLevel: '5',
    });
    setModalOpen(true);
  };

  const openEditProduct = (p: any) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku || '',
      categoryId: p.category_id || '',
      supplierId: p.supplier_id || '',
      unit: p.unit || 'pcs',
      purchasePrice: String(p.purchase_price),
      sellingPrice: String(p.selling_price),
      gstRate: String(p.gst_rate ?? 0),
      quantity: String(p.quantity),
      minStockLevel: String(p.min_stock_level),
    });
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        gstRate: Number(form.gstRate || 0),
        quantity: Number(form.quantity),
        minStockLevel: Number(form.minStockLevel),
      };
      if (editing) {
        await apiFetch(`/api/inventory/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Product updated successfully', 'success');
      } else {
        await apiFetch('/api/inventory', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Product added to inventory', 'success');
      }
      setModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save product', 'error');
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}" from inventory?`)) return;
    try {
      await apiFetch(`/api/inventory/${id}`, { method: 'DELETE' });
      showToast('Product removed', 'success');
      loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete product', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/inventory/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName }),
      });
      setNewCatName('');
      setCatModalOpen(false);
      showToast('Category added', 'success');
      loadData();
    } catch (err: any) {
      showToast(err?.message || 'Could not add category', 'error');
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/inventory/suppliers', {
        method: 'POST',
        body: JSON.stringify(supForm),
      });
      setSupForm({ name: '', phone: '', address: '', gstin: '' });
      setSupModalOpen(false);
      showToast('Supplier added', 'success');
      loadData();
    } catch (err: any) {
      showToast(err?.message || 'Could not add supplier', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#20202A]">Inventory Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track products, purchase & selling margins, suppliers, and automated restocking alerts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setCatModalOpen(true)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#20202A]"
          >
            + Category
          </button>
          <button
            onClick={() => setSupModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#20202A]"
          >
            <Truck className="w-3.5 h-3.5 text-[#7047E8]" />
            + Supplier
          </button>
          <button
            onClick={openAddProduct}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7047E8] hover:bg-[#5E37D6] text-white text-xs sm:text-sm font-bold shadow-glow"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-card">
            <p className="text-xs font-semibold text-slate-400">Total SKUs</p>
            <p className="text-xl font-extrabold text-[#20202A] mt-1">{summary.totalProducts}</p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-card">
            <p className="text-xs font-semibold text-emerald-600">In Stock</p>
            <p className="text-xl font-extrabold text-emerald-600 mt-1">{summary.inStockCount}</p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-card">
            <p className="text-xs font-semibold text-amber-600">Low Stock</p>
            <p className="text-xl font-extrabold text-amber-600 mt-1">{summary.lowStockCount}</p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-card">
            <p className="text-xs font-semibold text-rose-600">Out of Stock</p>
            <p className="text-xl font-extrabold text-rose-600 mt-1">{summary.outOfStockCount}</p>
          </div>
          <div className="col-span-2 lg:col-span-1 bg-white rounded-2xl p-4 border border-slate-100 shadow-card">
            <p className="text-xs font-semibold text-[#7047E8]">Stock Value (Cost)</p>
            <p className="text-xl font-extrabold text-[#20202A] mt-1">
              {formatINR(summary.totalInventoryCostValue)}
            </p>
          </div>
        </div>
      )}

      {/* Restocking Suggestions Banner */}
      {restockSuggestions.length > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm mb-3">
            <Sparkles className="w-4 h-4 text-amber-600" />
            Smart Restocking Suggestions ({restockSuggestions.length} item(s) based on live sales & min stock)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {restockSuggestions.slice(0, 6).map((s) => (
              <div key={s.productId} className="bg-white rounded-xl p-3.5 border border-amber-200/70">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-[#20202A]">{s.name}</p>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      s.urgency === 'Critical'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    Order +{s.suggestedReorderQty} {s.unit}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">{s.reason}</p>
                <p className="text-[11px] font-semibold text-[#7047E8] mt-1.5">
                  Supplier: {s.supplierName} • Est. Cost: {formatINR(s.estimatedReorderCost)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-card flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, category, or supplier..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-[#7047E8] outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white outline-none"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white outline-none"
        >
          <option value="">All Stock Status</option>
          <option value="In Stock">In Stock</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Out of Stock">Out of Stock</option>
        </select>
      </div>

      {/* Products Table */}
      {!loading && products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No products found"
          description="Add your shop items with purchase & selling prices, stock quantities, and reorder thresholds."
          actionLabel="Add First Product"
          onAction={openAddProduct}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Product</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Purchase</th>
                  <th className="py-3.5 px-4">Selling</th>
                  <th className="py-3.5 px-4">Stock</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Supplier</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#20202A]">{p.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        {p.sku && <span className="text-[11px] text-slate-400">SKU: {p.sku}</span>}
                        {Boolean(p.is_sample) && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-50 text-[#7047E8] text-[10px] font-bold">
                            Sample
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 text-xs">{p.category_name || '—'}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-600">{formatINR(p.purchase_price, 2)}</td>
                    <td className="py-3.5 px-4 font-bold text-[#20202A]">{formatINR(p.selling_price, 2)}</td>
                    <td className="py-3.5 px-4">
                      <span className="font-bold">{p.quantity}</span>{' '}
                      <span className="text-xs text-slate-400">{p.unit}</span>
                      <span className="block text-[10px] text-slate-400">Min: {p.min_stock_level}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                          p.stock_status === 'In Stock'
                            ? 'bg-emerald-50 text-emerald-700'
                            : p.stock_status === 'Low Stock'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {p.stock_status !== 'In Stock' && <AlertTriangle className="w-3 h-3" />}
                        {p.stock_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">{p.supplier_name || '—'}</td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEditProduct(p)}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#7047E8] hover:bg-[#7047E8]/10"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id, p.name)}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          aria-label={`Delete ${p.name}`}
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

      {/* Add/Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Product' : 'Add New Product'}
        subtitle="Set pricing, GST %, stock quantity, and low-stock threshold"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Product Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Aashirvaad Atta 5kg"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">SKU / Code</label>
              <input
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="GRN-101"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Unit</label>
              <select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Category</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Supplier</label>
              <select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              >
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Purchase Price (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Selling Price (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Available Quantity</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Minimum Stock Alert</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.minStockLevel}
                onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
              />
            </div>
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
              className="px-5 py-2.5 rounded-xl bg-[#7047E8] hover:bg-[#5E37D6] text-white text-sm font-bold shadow-glow"
            >
              {editing ? 'Update Product' : 'Save Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Category Modal */}
      <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title="Add Product Category" maxWidth="max-w-md">
        <form onSubmit={handleAddCategory} className="space-y-4">
          <input
            type="text"
            required
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="e.g. Beverages & Juices"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#7047E8]"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#7047E8] text-white text-sm font-bold">
            Create Category
          </button>
        </form>
      </Modal>

      {/* Add Supplier Modal */}
      <Modal open={supModalOpen} onClose={() => setSupModalOpen(false)} title="Add Wholesale Supplier" maxWidth="max-w-md">
        <form onSubmit={handleAddSupplier} className="space-y-3">
          <input
            type="text"
            required
            value={supForm.name}
            onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
            placeholder="Supplier / Distributor Name"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
          />
          <input
            type="tel"
            value={supForm.phone}
            onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
            placeholder="Phone Number"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
          />
          <input
            type="text"
            value={supForm.address}
            onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
            placeholder="Market / Address"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
          />
          <input
            type="text"
            value={supForm.gstin}
            onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })}
            placeholder="GSTIN (Optional)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#7047E8] text-white text-sm font-bold">
            Save Supplier
          </button>
        </form>
      </Modal>
    </div>
  );
}
