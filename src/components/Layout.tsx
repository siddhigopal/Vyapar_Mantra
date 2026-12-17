import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ReceiptIndianRupee,
  Users,
  FileText,
  Bot,
  FileScan,
  Sparkles,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Store,
  PlusCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/sales', label: 'Sales', icon: ShoppingCart },
  { to: '/expenses', label: 'Expenses', icon: ReceiptIndianRupee },
  { to: '/customers', label: 'Customers & Udhar', icon: Users },
  { to: '/invoices', label: 'Invoices', icon: FileText },
  { to: '/ai-assistant', label: 'AI Business Assistant', icon: Bot, badge: 'AI' },
  { to: '/ai-invoice-pilot', label: 'AI Invoice Pilot', icon: FileScan, badge: 'OCR' },
  { to: '/ai-operations', label: 'AI Operations', icon: Sparkles },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout() {
  const { user, shop, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#111118] text-white">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7047E8] to-[#54D6D0] flex items-center justify-center shadow-glow">
            <Store className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-base font-extrabold tracking-tight block leading-none">
              Vyapar<span className="text-[#54D6D0]">Mantra</span>
            </span>
            <span className="text-[10px] text-slate-400 font-medium tracking-wide">
              SMART SHOP PLATFORM
            </span>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Shop Pill */}
      <div className="px-4 pt-4 pb-2">
        <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-[#54D6D0] font-semibold">Active Shop</p>
          <p className="text-sm font-bold text-white truncate mt-0.5">{shop?.name || 'My Shop'}</p>
          <p className="text-[11px] text-slate-400 truncate">{shop?.category || 'Retail Store'}</p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#7047E8] to-[#5E37D6] text-white shadow-glow'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`
              }
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </div>
              {item.badge && (
                <span className="ml-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#54D6D0]/20 text-[#54D6D0]">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Owner & Logout Footer */}
      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="flex items-center gap-3 px-1">
          <div className="w-9 h-9 rounded-full bg-[#37216B] border border-[#7047E8]/50 flex items-center justify-center text-sm font-bold text-[#54D6D0] shrink-0">
            {user?.fullName?.charAt(0)?.toUpperCase() || 'S'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">{user?.fullName || 'Shop Owner'}</p>
            <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/20 border border-rose-500/20 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative w-72 max-w-[85vw] h-full z-10"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-slate-200/70 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-[#20202A] hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs font-semibold text-slate-400">
                Manage Smarter. Sell Better. Grow Faster.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate('/sales')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7047E8] hover:bg-[#5E37D6] text-white text-xs sm:text-sm font-semibold shadow-glow transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              <span>New Sale</span>
            </button>
            <button
              onClick={() => navigate('/ai-assistant')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#37216B]/10 hover:bg-[#37216B]/15 text-[#37216B] text-xs sm:text-sm font-semibold transition-all"
            >
              <Bot className="w-4 h-4 text-[#7047E8]" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
          </div>
        </header>

        {/* Page Outlet */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
