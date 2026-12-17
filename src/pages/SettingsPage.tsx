import React, { useState, useEffect } from 'react';
import { Store, ShieldCheck, Database, Sparkles, Trash2, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';

export function SettingsPage() {
  const { user, shop, integrations, refreshMe } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [shopName, setShopName] = useState(shop?.name || '');
  const [category, setCategory] = useState(shop?.category || 'Kirana / General Store');
  const [phone, setPhone] = useState(shop?.phone || '');
  const [address, setAddress] = useState(shop?.address || '');
  const [gstin, setGstin] = useState(shop?.gstin || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(user?.fullName || '');
    setShopName(shop?.name || '');
    setCategory(shop?.category || 'Kirana / General Store');
    setPhone(shop?.phone || '');
    setAddress(shop?.address || '');
    setGstin(shop?.gstin || '');
  }, [user, shop]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/auth/shop', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          name: shopName,
          category,
          phone,
          address,
          gstin,
        }),
      });
      await refreshMe();
      showToast('Shop profile updated!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedSample = async () => {
    try {
      const res = await apiFetch('/api/auth/seed-sample', { method: 'POST' });
      if (res.seeded) {
        showToast('Sample kirana data loaded (clearly marked as sample).', 'success');
      } else {
        showToast(res.reason || 'Shop already has data.', 'info');
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not seed sample data', 'error');
    }
  };

  const handleClearSample = async () => {
    try {
      await apiFetch('/api/auth/clear-sample', { method: 'DELETE' });
      showToast('All sample records removed.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not clear sample data', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-extrabold text-[#20202A]">Shop Settings &amp; Integrations</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage your shop details, GSTIN for invoices, AI configuration status, and sample data.
        </p>
      </div>

      {/* Shop Profile Form */}
      <form onSubmit={handleSave} className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card space-y-4">
        <h2 className="text-base font-bold text-[#20202A] flex items-center gap-2">
          <Store className="w-5 h-5 text-[#7047E8]" /> Shop Profile
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Owner Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 outline-none focus:border-[#7047E8]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Shop Name</label>
            <input
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 outline-none focus:border-[#7047E8]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">GSTIN (Optional)</label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="27AABCU9603R1ZM"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 uppercase outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Shop Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Main Market Road, Pune"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 outline-none"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#7047E8] hover:bg-[#5E37D6] text-white text-sm font-bold shadow-glow"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Integration Status */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card space-y-4">
        <h2 className="text-base font-bold text-[#20202A] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#7047E8]" /> Backend Integrations &amp; Environment Status
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
            <p className="font-bold text-slate-400 uppercase">Database &amp; Auth</p>
            <p className="text-sm font-extrabold text-[#20202A] mt-1">
              {integrations?.dbMode === 'postgres'
                ? 'Cloud PostgreSQL + JWT'
                : integrations?.dbMode === 'unconfigured'
                  ? 'Database Not Configured'
                  : 'Local SQLite + JWT'}
            </p>
            <p className="text-slate-500 mt-1">
              {integrations?.persistence === 'cloud-postgres'
                ? 'Persistent cloud PostgreSQL active across all serverless instances'
                : integrations?.persistence === 'not-configured'
                  ? 'Set DATABASE_URL or POSTGRES_URL in Vercel Environment Variables'
                  : 'Persistent local SQLite storage'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
            <p className="font-bold text-slate-400 uppercase">Gemini AI Engine</p>
            <p
              className={`text-sm font-extrabold mt-1 ${
                integrations?.geminiConfigured ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {integrations?.geminiConfigured ? `Active (${integrations.geminiModel})` : 'Needs GEMINI_API_KEY'}
            </p>
            <p className="text-slate-500 mt-1">
              {integrations?.geminiConfigured
                ? 'Function calling & Invoice AI ready'
                : 'Add GEMINI_API_KEY in .env to enable AI Assistant'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
            <p className="font-bold text-slate-400 uppercase">Invoice OCR</p>
            <p className="text-sm font-extrabold text-emerald-600 mt-1">Ready</p>
            <p className="text-slate-500 mt-1">{integrations?.ocrEngine || 'tesseract.js + pdf-parse'}</p>
          </div>
        </div>
      </div>

      {/* Sample Data Management */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-[#20202A] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#7047E8]" /> Sample Starter Data
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Load sample Indian kirana products, sales &amp; Udhar for testing, or clear all sample records cleanly.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSeedSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7047E8]/10 text-[#7047E8] text-xs font-bold hover:bg-[#7047E8]/20"
          >
            <Sparkles className="w-3.5 h-3.5" /> Load Sample Data
          </button>
          <button
            type="button"
            onClick={handleClearSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Sample Data
          </button>
        </div>
      </div>
    </div>
  );
}
