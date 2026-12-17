import { useEffect, useState, useCallback } from 'react';
import { BarChart3, Download, FileSpreadsheet, Calendar } from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { apiFetch, getStoredToken } from '../lib/api';
import { formatINR } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';

export function AnalyticsPage() {
  const { showToast } = useToast();
  const { shop } = useAuth();
  const [days, setDays] = useState('30');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportTab, setReportTab] = useState<'pnl' | 'daily' | 'weekly' | 'monthly' | 'inventory' | 'credits'>('pnl');
  const [data, setData] = useState<any>(null);

  const loadAnalytics = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (startDate || endDate) {
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
      } else {
        params.set('days', days);
      }
      const res = await apiFetch(`/api/analytics?${params.toString()}`);
      setData(res);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load analytics', 'error');
    }
  }, [days, startDate, endDate, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const exportCsv = async (type: 'sales' | 'expenses' | 'inventory' | 'customers') => {
    try {
      const token = getStoredToken();
      const res = await fetch(`/api/analytics/export?type=${type}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vyaparmantra-${type}-report.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${type} CSV report`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to export CSV', 'error');
    }
  };

  const exportPdfSummary = () => {
    if (!data) return;
    const doc = new jsPDF();
    doc.setFillColor(55, 33, 107);
    doc.rect(0, 0, 210, 32, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(17);
    doc.text(`${shop?.name || 'VyaparMantra'} — Business Report`, 14, 15);
    doc.setFontSize(10);
    doc.text(`Generated on ${new Date().toLocaleDateString('en-IN')}`, 14, 24);

    doc.setTextColor(32, 32, 42);
    doc.setFontSize(12);
    let y = 46;
    const lines = [
      `Total Revenue: Rs.${Number(data.sales.totalRevenue).toFixed(2)} (${data.sales.totalTransactions} bills)`,
      `Total Expenses: Rs.${Number(data.expenses.totalExpenses).toFixed(2)} (${data.expenses.expenseCount} entries)`,
      `Cost of Goods Sold (COGS): Rs.${Number(data.profit.cogs).toFixed(2)}`,
      `Gross Profit: Rs.${Number(data.profit.grossProfit).toFixed(2)}`,
      `Net Profit (Revenue - Expenses): Rs.${Number(data.profit.netProfit).toFixed(2)}`,
      `Profit Margin: ${data.profit.profitMarginPct}%`,
      `Total Products: ${data.inventory.totalProducts} (Low: ${data.inventory.lowStockCount}, Out: ${data.inventory.outOfStockCount})`,
      `Inventory Cost Value: Rs.${Number(data.inventory.totalInventoryCostValue).toFixed(2)}`,
      `Total Pending Udhar: Rs.${Number(data.credits.totalPendingUdhar).toFixed(2)} (${data.credits.pendingCustomersCount} customers)`,
    ];
    for (const line of lines) {
      doc.text(line, 14, y);
      y += 9;
    }
    doc.save('vyaparmantra-business-report.pdf');
    showToast('Downloaded PDF Business Report', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#20202A]">Analytics &amp; Business Reports</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daily, weekly &amp; monthly sales, Profit &amp; Loss, inventory valuation, and Udhar exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white rounded-xl px-3 py-2 border border-slate-200 text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#7047E8]" />
            <select
              value={days}
              onChange={(e) => {
                setStartDate('');
                setEndDate('');
                setDays(e.target.value);
              }}
              className="outline-none bg-transparent font-semibold"
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
              <option value="365">Last 1 Year</option>
            </select>
          </div>
          <button
            onClick={() => exportCsv('sales')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Sales CSV
          </button>
          <button
            onClick={() => exportCsv('expenses')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-600" />
            Expenses CSV
          </button>
          <button
            onClick={() => exportCsv('inventory')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#7047E8]" />
            Inventory CSV
          </button>
          <button
            onClick={() => exportCsv('customers')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-rose-600" />
            Udhar CSV
          </button>
          <button
            onClick={exportPdfSummary}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7047E8] text-white text-xs font-bold shadow-glow"
          >
            <Download className="w-3.5 h-3.5" />
            PDF Summary
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'pnl', label: 'Profit & Loss' },
          { id: 'daily', label: 'Daily Sales' },
          { id: 'weekly', label: 'Weekly Sales' },
          { id: 'monthly', label: 'Monthly Revenue' },
          { id: 'inventory', label: 'Inventory Valuation' },
          { id: 'credits', label: 'Customer Credit Report' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setReportTab(t.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              reportTab === t.id ? 'bg-[#7047E8] text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {data && (
        <>
          {reportTab === 'pnl' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card space-y-4">
                <h2 className="text-base font-bold text-[#20202A] flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#7047E8]" /> Profit &amp; Loss Statement
                </h2>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-600">Total Sales Revenue</span>
                    <span className="font-bold text-[#20202A]">{formatINR(data.profit.totalRevenue, 2)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-600">Cost of Goods Sold (COGS)</span>
                    <span className="font-semibold text-slate-700">-{formatINR(data.profit.cogs, 2)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-600">Gross Profit</span>
                    <span className="font-bold text-emerald-600">{formatINR(data.profit.grossProfit, 2)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-600">Operating &amp; Recorded Expenses</span>
                    <span className="font-semibold text-rose-600">-{formatINR(data.profit.totalExpenses, 2)}</span>
                  </div>
                  <div className="flex justify-between py-3 rounded-xl bg-[#7047E8]/5 px-4">
                    <span className="font-extrabold text-[#37216B]">Net Profit (Revenue − Expenses)</span>
                    <span className="font-extrabold text-[#7047E8] text-lg">{formatINR(data.profit.netProfit, 2)}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card">
                <h3 className="text-base font-bold text-[#20202A] mb-4">Expense Breakdown</h3>
                <div className="space-y-3">
                  {(data.expenses.byCategory || []).map((c: any) => (
                    <div key={c.category} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>{c.category}</span>
                        <span>{formatINR(c.amount, 2)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-[#7047E8] rounded-full"
                          style={{
                            width: `${
                              data.expenses.totalExpenses > 0
                                ? Math.min(100, (c.amount / data.expenses.totalExpenses) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {reportTab === 'daily' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card">
              <h3 className="text-base font-bold mb-4">Daily Sales &amp; Profit</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.dailySales}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: any) => formatINR(Number(val))} />
                    <Legend />
                    <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#7047E8" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="profit" name="Net Profit" stroke="#54D6D0" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {reportTab === 'weekly' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card">
              <h3 className="text-base font-bold mb-4">Weekly Sales Performance</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weeklySales}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: any) => formatINR(Number(val))} />
                    <Legend />
                    <Bar dataKey="revenue" name="Revenue" fill="#7047E8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill="#37216B" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="profit" name="Profit" fill="#54D6D0" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {reportTab === 'monthly' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card">
              <h3 className="text-base font-bold mb-4">Monthly Revenue Report</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: any) => formatINR(Number(val))} />
                    <Legend />
                    <Bar dataKey="revenue" name="Revenue" fill="#7047E8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="profit" name="Profit" fill="#54D6D0" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {reportTab === 'inventory' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card space-y-4">
              <div className="flex flex-wrap gap-6 text-sm">
                <div>
                  <span className="text-slate-400 text-xs block">Inventory Cost Value</span>
                  <span className="font-extrabold text-lg">{formatINR(data.inventory.totalInventoryCostValue, 2)}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-xs block">Inventory Retail Value</span>
                  <span className="font-extrabold text-lg text-[#7047E8]">
                    {formatINR(data.inventory.totalInventoryRetailValue, 2)}
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3">Qty</th>
                      <th className="py-2.5 px-3">Cost Value</th>
                      <th className="py-2.5 px-3">Retail Value</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.inventory.products || []).map((p: any) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3 font-bold">{p.name}</td>
                        <td className="py-2.5 px-3">{p.quantity} {p.unit}</td>
                        <td className="py-2.5 px-3">{formatINR(p.stock_value, 2)}</td>
                        <td className="py-2.5 px-3">{formatINR(p.retail_value, 2)}</td>
                        <td className="py-2.5 px-3 font-semibold">{p.stock_status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {reportTab === 'credits' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-card space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-base font-bold">Customer Credit (Udhar) Report</h3>
                <span className="text-sm font-extrabold text-rose-600">
                  Total Pending: {formatINR(data.credits.totalPendingUdhar, 2)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Phone</th>
                      <th className="py-2.5 px-3">Total Purchases</th>
                      <th className="py-2.5 px-3">Paid</th>
                      <th className="py-2.5 px-3 text-right">Pending Udhar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.credits.customers || []).map((c: any) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-3 font-bold">{c.name}</td>
                        <td className="py-2.5 px-3">{c.phone || '—'}</td>
                        <td className="py-2.5 px-3">{formatINR(c.total_purchases, 2)}</td>
                        <td className="py-2.5 px-3 text-emerald-600">{formatINR(c.total_paid, 2)}</td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-rose-600">
                          {formatINR(c.pending_udhar, 2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
