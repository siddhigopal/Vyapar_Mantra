import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Lock, Mail, Store, ArrowRight, Sparkles, CheckCircle2 } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import { SupermarketIllustration } from '../components/ui/SupermarketIllustration';
import { Modal } from '../components/ui/Modal';

export function LoginPage() {
  const { login, integrations } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [devCodeNotice, setDevCodeNotice] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // Google OAuth setup notice modal
  const [googleSetupOpen, setGoogleSetupOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password, rememberMe);
      showToast('Welcome back to VyaparMantra!', 'success');
      navigate('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    const supaUrl = import.meta.env.VITE_SUPABASE_URL;
    const supaAnon = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!supaUrl || !supaAnon) {
      setGoogleSetupOpen(true);
      return;
    }
    try {
      const supabase = createClient(supaUrl, supaAnon);
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/dashboard` },
      });
      if (oauthErr) throw oauthErr;
    } catch (err: any) {
      showToast(err?.message || 'Google authentication failed.', 'error');
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetBusy(true);
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      if (res.devResetCode) {
        setDevCodeNotice(`Local dev reset code: ${res.devResetCode}`);
      }
      setResetStep('confirm');
      showToast(res.message || 'Reset code generated.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate reset code.', 'error');
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetBusy(true);
    try {
      const res = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail, resetCode, newPassword }),
      });
      showToast(res.message || 'Password updated!', 'success');
      setForgotOpen(false);
      setResetStep('request');
      setDevCodeNotice('');
      setResetCode('');
      setNewPassword('');
    } catch (err: any) {
      showToast(err?.message || 'Could not reset password.', 'error');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F6F7FB]">
      {/* Left Purple Gradient Supermarket Illustration Panel */}
      <div className="lg:w-[52%] purple-hero-gradient text-white relative overflow-hidden flex flex-col justify-between p-8 sm:p-12 lg:p-14">
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#54D6D0]/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#37216B]/70 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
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

        <div className="relative z-10 my-8 lg:my-0">
          <SupermarketIllustration />
        </div>

        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#54D6D0]">
            <Sparkles className="w-3.5 h-3.5" />
            Built for Indian Kirana & Retail Stores
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">
            Your AI Accountant, Inventory Manager & Growth Advisor.
          </h2>
          <div className="flex flex-wrap gap-4 pt-1 text-xs text-purple-100/90">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#54D6D0]" /> Real-time Udhar Ledger
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#54D6D0]" /> AI Invoice OCR
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#54D6D0]" /> English & Hindi AI Chat
            </span>
          </div>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-md bg-white rounded-3xl shadow-soft border border-slate-100 p-7 sm:p-9"
        >
          <div className="mb-7">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#20202A] tracking-tight">Welcome Back</h2>
            <p className="text-sm text-slate-500 mt-1.5">
              Sign in to manage your inventory, sales, Udhar, and AI insights.
            </p>
          </div>

          {integrations && integrations.dbConfigured === false && (
            <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 space-y-1">
              <p className="font-bold">Cloud PostgreSQL Database Required on Vercel</p>
              <p>
                Add <code className="px-1 py-0.5 bg-amber-100 rounded">DATABASE_URL</code> (or{' '}
                <code className="px-1 py-0.5 bg-amber-100 rounded">POSTGRES_URL</code>) from Supabase PostgreSQL or Vercel/Neon Postgres in Vercel Environment Variables and redeploy.
              </p>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@mykirana.in"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] focus:ring-4 focus:ring-[#7047E8]/10 outline-none text-sm transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#7047E8] focus:ring-4 focus:ring-[#7047E8]/10 outline-none text-sm transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#7047E8] focus:ring-[#7047E8]"
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email);
                  setForgotOpen(true);
                }}
                className="text-sm font-semibold text-[#7047E8] hover:text-[#37216B] transition-colors"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#7047E8] to-[#5B35D5] hover:from-[#5E37D6] hover:to-[#4B28BF] text-white font-bold text-sm shadow-glow flex items-center justify-center gap-2 transition-all disabled:opacity-60"
            >
              {submitting ? 'Signing In...' : 'Sign In'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-semibold text-slate-400 uppercase">Or continue with</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full py-3 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-[#20202A] flex items-center justify-center gap-2.5 transition-all"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            Sign in with Google
          </button>

          <p className="mt-7 text-center text-sm text-slate-500">
            New to VyaparMantra?{' '}
            <Link to="/signup" className="font-bold text-[#7047E8] hover:text-[#37216B]">
              Create Account
            </Link>
          </p>
        </motion.div>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Password Recovery"
        subtitle="Reset your VyaparMantra shop owner password securely"
      >
        {resetStep === 'request' ? (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Registered Email</label>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="owner@mykirana.in"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#7047E8] outline-none text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={resetBusy}
              className="w-full py-3 rounded-xl bg-[#7047E8] text-white font-semibold text-sm hover:bg-[#5E37D6] disabled:opacity-60"
            >
              {resetBusy ? 'Generating Code...' : 'Generate Reset Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            {devCodeNotice && (
              <div className="p-3 rounded-xl bg-[#7047E8]/10 border border-[#7047E8]/25 text-xs font-semibold text-[#37216B]">
                {devCodeNotice}
              </div>
            )}
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Reset Code</label>
              <input
                type="text"
                required
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                placeholder="Enter 8-character code"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#7047E8] outline-none text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#7047E8] outline-none text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={resetBusy}
              className="w-full py-3 rounded-xl bg-[#7047E8] text-white font-semibold text-sm hover:bg-[#5E37D6] disabled:opacity-60"
            >
              {resetBusy ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </Modal>

      {/* Google OAuth Configuration Setup Notice */}
      <Modal
        open={googleSetupOpen}
        onClose={() => setGoogleSetupOpen(false)}
        title="Google OAuth Setup Required"
        subtitle="Connect Supabase Auth to enable Google Sign-In"
      >
        <div className="space-y-3 text-sm text-slate-600">
          <p>
            Google Sign-In requires Supabase Auth credentials. Currently the app is running in secure local authentication mode.
          </p>
          <div className="rounded-xl bg-slate-900 text-slate-100 p-4 font-mono text-xs space-y-1">
            <p className="text-[#54D6D0]"># Add to your .env file:</p>
            <p>VITE_SUPABASE_URL=https://your-project.supabase.co</p>
            <p>VITE_SUPABASE_ANON_KEY=your-supabase-anon-key</p>
          </div>
          <p className="text-xs text-slate-500">
            Enable the Google provider inside your Supabase Authentication dashboard, or sign in right now using your email & password.
          </p>
        </div>
      </Modal>
    </div>
  );
}
