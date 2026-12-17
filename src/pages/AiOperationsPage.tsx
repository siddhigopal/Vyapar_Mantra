import { useEffect, useState, useCallback } from 'react';
import { PackageCheck, AlertCircle, TrendingUp, Sparkles, RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import { useToast } from '../context/ToastContext';

export function AiOperationsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'restock' | 'expenses' | 'growth'>('restock');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/operations/intelligence');
      setData(res);
    } catch (err: any) {
      showToast(err?.message || 'Failed to run operations intelligence', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#20202A]">AI Business Operations Intelligence</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Automated restocking math, expense anomaly detection, and data-backed growth recommendations.
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#20202A]"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#7047E8] ${loading ? 'animate-spin' : ''}`} />
          Re-analyze Shop Data
        </button>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setTab('restock')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            tab === 'restock' ? 'bg-[#7047E8] text-white shadow-glow' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          Smart Restocking ({data?.restockRecommendations?.length || 0})
        </button>
        <button
          onClick={() => setTab('expenses')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            tab === 'expenses' ? 'bg-[#7047E8] text-white shadow-glow' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <AlertCircle className="w-4 h-4" />
          Expense Intelligence ({data?.expenseAnomalies?.length || 0})
        </button>
        <button
          onClick={() => setTab('growth')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            tab === 'growth' ? 'bg-[#7047E8] text-white shadow-glow' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          Business Growth Advisor ({data?.growthRecommendations?.length || 0})
        </button>
      </div>

      {/* Tab 1: Smart Restocking Intelligence */}
      {tab === 'restock' && data && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#20202A]">Products Requiring Restocking</h2>
            {data.restockRecommendations.length === 0 ? (
              <p className="text-sm text-emerald-600 font-semibold">All products currently have healthy stock coverage!</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.restockRecommendations.map((r: any) => (
                  <div key={r.productId} className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="font-bold text-sm text-[#20202A]">{r.name}</p>
                        <p className="text-xs text-slate-500">
                          Current: {r.currentStock} {r.unit} • Min: {r.minStockLevel} • Demand: {r.avgDailyDemand}/day
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                          r.urgency === 'Critical'
                            ? 'bg-rose-50 text-rose-700'
                            : r.urgency === 'High'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-purple-50 text-[#7047E8]'
                        }`}
                      >
                        {r.urgency}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5">{r.reason}</p>
                    <div className="flex justify-between text-xs font-bold pt-1">
                      <span className="text-[#7047E8]">Suggested Reorder: +{r.suggestedReorderQty} {r.unit}</span>
                      <span className="text-slate-600">Est. Cost: {formatINR(r.estimatedReorderCost)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 space-y-3">
              <h3 className="text-base font-bold text-[#20202A]">Slow-Moving Products (30d)</h3>
              {data.slowMovingProducts.length === 0 ? (
                <p className="text-xs text-slate-400">No slow-moving items detected.</p>
              ) : (
                data.slowMovingProducts.map((p: any) => (
                  <div key={p.productId} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>{p.name}</span>
                      <span className="text-amber-700">Tied Capital: {formatINR(p.tiedUpCapital)}</span>
                    </div>
                    <p className="text-slate-500">{p.reason}</p>
                  </div>
                ))
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 space-y-3">
              <h3 className="text-base font-bold text-[#20202A]">Overstocked Products</h3>
              {data.overstockedProducts.length === 0 ? (
                <p className="text-xs text-slate-400">No overstocked items detected.</p>
              ) : (
                data.overstockedProducts.map((p: any) => (
                  <div key={p.productId} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>{p.name}</span>
                      <span className="text-[#7047E8]">Tied Capital: {formatINR(p.tiedUpCapital)}</span>
                    </div>
                    <p className="text-slate-500">{p.reason}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Expense Intelligence */}
      {tab === 'expenses' && data && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#20202A]">Detected Expense Anomalies &amp; Hygiene Checks</h2>
          {data.expenseAnomalies.length === 0 ? (
            <p className="text-sm text-emerald-600 font-semibold">
              All expense records look clean—no duplicates, missing fields, or unusual spikes detected!
            </p>
          ) : (
            <div className="space-y-3">
              {data.expenseAnomalies.map((a: any, idx: number) => (
                <div
                  key={idx}
                  className={`rounded-xl p-4 border ${
                    a.severity === 'red' ? 'bg-rose-50/60 border-rose-200' : 'bg-amber-50/60 border-amber-200'
                  }`}
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        a.severity === 'red' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {a.issueType}
                    </span>
                    <span className="text-xs font-bold text-slate-600">
                      {a.category} • {formatINR(a.amount)} • {a.date}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#20202A] mt-2">{a.message}</p>
                  <p className="text-xs text-slate-600 mt-1">
                    <strong>Action:</strong> {a.recommendation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Business Growth Advisor */}
      {tab === 'growth' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {data.growthRecommendations.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl p-6 border border-slate-100 text-sm text-slate-500">
              Record more sales, inventory, and expense transactions to generate personalized growth strategies.
            </div>
          ) : (
            data.growthRecommendations.map((g: any, idx: number) => (
              <div key={idx} className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 space-y-3">
                <div className="flex items-center gap-2 text-[#7047E8] font-bold text-sm">
                  <Sparkles className="w-4 h-4" />
                  {g.area}
                </div>
                <div className="space-y-2 text-xs">
                  <p className="text-[#20202A]">
                    <strong className="uppercase text-slate-400 block text-[10px]">Problem Identified</strong>
                    {g.problem}
                  </p>
                  <p className="text-slate-600 bg-slate-50 rounded-lg p-2.5">
                    <strong className="uppercase text-slate-400 block text-[10px]">Supporting Business Data</strong>
                    {g.supportingData}
                  </p>
                  <p className="text-[#20202A]">
                    <strong className="uppercase text-slate-400 block text-[10px]">Recommended Action</strong>
                    {g.recommendedAction}
                  </p>
                  <p className="text-emerald-700 font-bold bg-emerald-50 rounded-lg p-2.5">
                    {g.expectedBenefit}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
