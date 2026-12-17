import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Store, User, Mail, Phone, Lock, Tag, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SupermarketIllustration } from '../components/ui/SupermarketIllustration';

const SHOP_CATEGORIES = [
  'Kirana / General Store',
  'Supermarket / Mini Mart',
  'Grocery & Fruits / Vegetables',
  'Dairy & Bakery',
  'Pharmacy & Medical',
  'Electronics & Mobile',
  'Hardware & Paints',
  'Clothing & Apparel',
  'Other Retail',
];

export function SignupPage() {
  const { signup, integrations } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [shopName, setShopName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [shopCategory, setShopCategory] = useState(SHOP_CATEGORIES[0]);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [includeSampleData, setIncludeSampleData] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await signup({
        fullName,
        shopName,
        email,
        phone,
        password,
        confirmPassword,
        shopCategory,
        includeSampleData,
      });
      showToast(`Shop "${shopName}" created successfully!`, 'success');
      navigate('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F6F7FB]">
      {/* Left Brand Panel */}
      <div className="lg:w-[46%] purple-hero-gradient text-white relative overflow-hidden flex flex-col justify-between p-8 sm:p-12">
        <div className="flex items-center gap-3 relative z-10">
          <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center">
            <Store className="w-6 h-6 text-[#54D6D0]" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">
              Vyapar<span className="text-[#54D6D0]">Mantra</span>
            </h1>
            <p className="text-xs text-purple-200 font-medium">Manage Smarter. Sell Better. Grow Faster.</p>
          </div>
        </div>

        <div className="relative z-10 my-8">
          <SupermarketIllustration />
        </div>

        <div className="relative z-10">
          <h2 className="text-2xl font-extrabold leading-snug">
            Launch your digital dukaan in 60 seconds.
          </h2>
          <p className="text-sm text-purple-100/85 mt-2">
            Every shop gets isolated data storage, GST invoicing, customer Udhar ledger, and Gemini AI insights.
          </p>
        </div>
      </div>

      {/* Right Signup Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-lg bg-white rounded-3xl shadow-soft border border-slate-100 p-7 sm:p-9"
        >
          <div className="mb-6">
            <h2 className="text-2xl font-extrabold text-[#20202A]">Create Your Shop Account</h2>
            <p className="text-sm text-slate-500 mt-1">Start managing inventory, billing, expenses & AI intelligence.</p>
          </div>

          {integrations && integrations.dbConfigured === false && (
            <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 space-y-1">
              <p className="font-bold">Cloud PostgreSQL Database Required on Vercel</p>
              <p>
                Add <code className="px-1 py-0.5 bg-amber-100 rounded">DATABASE_URL</code> (or{' '}
                <code className="px-1 py-0.5 bg-amber-100 rounded">POSTGRES_URL</code>) from Supabase PostgreSQL or Vercel/Neon Postgres in Vercel Environment Variables and redeploy.
              </p>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Rajesh Agarwal"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Shop Name</label>
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Agarwal Super Mart"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rajesh@agarwalmart.in"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Phone Number</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Shop Category</label>
              <div className="relative">
                <Tag className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <select
                  value={shopCategory}
                  onChange={(e) => setShopCategory(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] outline-none text-sm"
                >
                  {SHOP_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] outline-none text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Confirm Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#7047E8]/5 border border-[#7047E8]/15 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSampleData}
                onChange={(e) => setIncludeSampleData(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-[#7047E8] focus:ring-[#7047E8]"
              />
              <span className="text-xs text-slate-600">
                <strong className="text-[#37216B]">Load starter sample kirana data</strong> (clearly tagged as sample records; you can clear it anytime with 1 click).
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#7047E8] to-[#5B35D5] hover:from-[#5E37D6] hover:to-[#4B28BF] text-white font-bold text-sm shadow-glow flex items-center justify-center gap-2 transition-all disabled:opacity-60"
            >
              {submitting ? 'Creating Shop...' : 'Create Shop Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            Already have a VyaparMantra account?{' '}
            <Link to="/login" className="font-bold text-[#7047E8] hover:text-[#37216B]">
              Sign In
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
