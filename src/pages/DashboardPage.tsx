import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IndianRupee,
  ReceiptIndianRupee,
  TrendingUp,
  Package,
  AlertTriangle,
  Wallet,
  Sparkles,
  ArrowRight,
  Calendar,
  Trash2,
  Bot,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import { KpiCard } from '../components/ui/KpiCard';
import { useToast } from '../context/ToastContext';

const PIE_COLORS = ['#7047E8', '#54D6D0', '#37216B', '#F59E0B', '#EC4899', '#10B981', '#64748B'];

export function DashboardPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate || endDate) {
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
      } else if (range !== 'all') {
        params.set('range', range);
      }
      const res = await apiFetch(`/api/dashboard/summary?${params.toString()}`);
      setData(res);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load dashboard summary', 'error');
    } finally {
      setLoading(false);
    }
  }, [range, startDate, endDate, showToast]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleClearSample = async () => {
    try {
      await apiFetch('/api/auth/clear-sample', { method: 'DELETE' });
      showToast('Sample data cleared. Your shop now shows only your real records.', 'success');
      loadSummary();
    } catch (err: any) {
      showToast(err?.message || 'Failed to clear sample data', 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-20 rounded-2xl bg-white/70" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-32 rounded-2xl bg-white/70" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = data?.kpis || {
    totalRevenue: 0,
    totalExpenses: 0,
    netProfit: 0,
    totalProducts: 0,
    lowStockAlerts: 0,
    pendingUdhar: 0,
    totalTransactions: 0,
    profitMarginPct: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header + Date Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#20202A] tracking-tight">
            Welcome Back, Shop Owner!
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Your business at a glance. Let&apos;s make today productive.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white rounded-xl p-1 border border-slate-200 shadow-sm">
            {(['7d', '30d', '90d', 'all'] as const).map((r) => (
              <button
                key={r}
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                  setRange(r);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  range === r && !startDate && !endDate
                    ? 'bg-[#7047E8] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#20202A]'
                }`}
              >
                {r === 'all' ? 'All Time' : r.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-white rounded-xl px-3 py-1.5 border border-slate-200 text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#7047E8]" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="outline-none text-slate-600 bg-transparent"
              aria-label="Start date"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="outline-none text-slate-600 bg-transparent"
              aria-label="End date"
            />
          </div>
        </div>
      </div>

      {/* Clear Sample Data Banner */}
      {data?.hasSampleData && (
        <div className="rounded-2xl bg-gradient-to-r from-[#37216B] to-[#7047E8] text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-soft">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-[#54D6D0] shrink-0" />
            <p className="text-xs sm:text-sm font-medium">
              <strong>Sample Starter Data Active:</strong> Sample kirana items, sales, and Udhar accounts are loaded for exploration alongside your real entries.
            </p>
          </div>
          <button
            onClick={handleClearSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold shrink-0 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Sample Data
          </button>
        </div>
      )}

      {/* 6 Financial Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        <KpiCard
          title="Total Revenue"
          value={kpis.totalRevenue}
          subtitle={`${kpis.totalTransactions} recorded sales`}
          icon={IndianRupee}
          accent="purple"
          delay={0}
        />
        <KpiCard
          title="Total Expenses"
          value={kpis.totalExpenses}
          subtitle="Operating & stock expenses"
          icon={ReceiptIndianRupee}
          accent="indigo"
          delay={0.05}
        />
        <KpiCard
          title="Net Profit"
          value={kpis.netProfit}
          subtitle={`Margin: ${kpis.profitMarginPct}%`}
          icon={TrendingUp}
          accent="emerald"
          delay={0.1}
        />
        <KpiCard
          title="Total Products"
          value={kpis.totalProducts}
          isCurrency={false}
          subtitle="Active SKUs in inventory"
          icon={Package}
          accent="cyan"
          delay={0.15}
        />
        <KpiCard
          title="Low Stock Alerts"
          value={kpis.lowStockAlerts}
          isCurrency={false}
          subtitle="Items at or below min level"
          icon={AlertTriangle}
          accent="amber"
          delay={0.2}
        />
        <KpiCard
          title="Pending Udhar"
          value={kpis.pendingUdhar}
          subtitle="Receivable from credit customers"
          icon={Wallet}
          accent="rose"
          delay={0.25}
        />
      </div>

      {/* AI Insight Widget */}
      <div className="rounded-2xl bg-gradient-to-br from-[#111118] via-[#22183E] to-[#37216B] text-white p-6 shadow-soft border border-white/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#7047E8] to-[#54D6D0] flex items-center justify-center shadow-glow">
              <Bot className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold">AI Business Insights</h2>
              <p className="text-xs text-purple-200/80">
                Real-time intelligence calculated directly from your live shop database
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => navigate('/ai-operations')}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors"
            >
              Operations Advisor
            </button>
            <button
              onClick={() => navigate('/ai-assistant')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#54D6D0] hover:bg-[#43C5BF] text-[#111118] text-xs font-bold transition-colors"
            >
              Chat with AI Assistant
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {(data?.aiInsights || []).length === 0 ? (
            <div className="col-span-full rounded-xl bg-white/5 border border-white/10 p-4 text-sm text-purple-100">
              Add products, sales, or expenses to unlock personalized AI insights for your store.
            </div>
          ) : (
            data.aiInsights.map((item: any, idx: number) => (
              <div
                key={idx}
                className="rounded-xl bg-white/10 backdrop-blur-md border border-white/10 p-4 hover:bg-white/15 transition-colors"
              >
                <span
                  className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider mb-2 ${
                    item.type === 'success'
                      ? 'bg-emerald-400/20 text-emerald-300'
                      : item.type === 'warning'
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-[#54D6D0]/20 text-[#54D6D0]'
                  }`}
                >
                  {item.type === 'warning' ? 'Action Needed' : item.type === 'success' ? 'Top Performer' : 'Cashflow'}
                </span>
                <p className="text-sm font-bold text-white leading-snug">{item.title}</p>
                <p className="text-xs text-purple-100/80 mt-1.5 leading-relaxed">{item.detail}</p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Charts Row 1: Weekly/Daily Sales + Monthly Revenue & Profit */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-card border border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#20202A]">Weekly & Daily Sales</h3>
              <p className="text-xs text-slate-400">Daily revenue vs expenses trend</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.charts?.dailyTrends || []}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7047E8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#7047E8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#54D6D0" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#54D6D0" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  formatter={(val: any) => formatINR(Number(val))}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0' }}
                />
                <Legend />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#7047E8" strokeWidth={2.5} fill="url(#revGrad)" />
                <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#54D6D0" strokeWidth={2} fill="url(#expGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-card border border-slate-100">
          <div className="mb-4">
            <h3 className="text-base font-bold text-[#20202A]">Monthly Revenue, Profit & Loss</h3>
            <p className="text-xs text-slate-400">Monthly financial comparison</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.charts?.monthlyRevenueProfit || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  formatter={(val: any) => formatINR(Number(val))}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0' }}
                />
                <Legend />
                <Bar dataKey="revenue" name="Revenue" fill="#7047E8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#37216B" radius={[6, 6, 0, 0]} />
                <Bar dataKey="profit" name="Net Profit" fill="#54D6D0" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Expense Breakdown, Top-Selling Products, Inventory Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-card border border-slate-100">
          <h3 className="text-base font-bold text-[#20202A]">Expense Breakdown</h3>
          <p className="text-xs text-slate-400 mb-4">Spending distribution by category</p>
          <div className="h-64">
            {(data?.charts?.expenseBreakdown || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No expenses recorded in this period
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.charts.expenseBreakdown}
                    dataKey="amount"
                    nameKey="category"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {data.charts.expenseBreakdown.map((_: any, i: number) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => formatINR(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-card border border-slate-100">
          <h3 className="text-base font-bold text-[#20202A]">Top-Selling Products</h3>
          <p className="text-xs text-slate-400 mb-4">Ranked by revenue generated</p>
          <div className="h-64">
            {(data?.charts?.topSellingProducts || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No product sales yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.charts.topSellingProducts.slice(0, 5)}
                  layout="vertical"
                  margin={{ left: 10, right: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis
                    type="category"
                    dataKey="product_name"
                    width={110}
                    tick={{ fontSize: 10, fill: '#20202A' }}
                    tickFormatter={(v: string) => (v.length > 16 ? `${v.slice(0, 15)}…` : v)}
                  />
                  <Tooltip formatter={(val: any) => formatINR(Number(val))} />
                  <Bar dataKey="total_revenue" name="Revenue" fill="#7047E8" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-card border border-slate-100">
          <h3 className="text-base font-bold text-[#20202A]">Inventory Performance</h3>
          <p className="text-xs text-slate-400 mb-4">Live stock health breakdown</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.charts?.inventoryDistribution || []}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={4}
                >
                  {(data?.charts?.inventoryDistribution || []).map((entry: any, i: number) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
