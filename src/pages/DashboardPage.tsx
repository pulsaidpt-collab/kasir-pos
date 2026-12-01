import React, { useEffect, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatDateTimeId, formatNumberId, formatRupiah, todayIsoJakarta } from '../shared/format.ts';
import { Icon } from '../components/Icon.tsx';

interface DashboardPageProps {
  business: BusinessSummary;
  activeBranchId: string;
  onNavigate: (page: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  business,
  activeBranchId,
  onNavigate,
}) => {
  const { apiFetch } = useAuth();
  const [period, setPeriod] = useState<'7d' | '30d' | 'today'>('30d');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const end = todayIsoJakarta();
        const startDate = new Date();
        if (period === 'today') {
          startDate.setDate(startDate.getDate());
        } else if (period === '7d') {
          startDate.setDate(startDate.getDate() - 7);
        } else {
          startDate.setDate(startDate.getDate() - 30);
        }
        const start = period === 'today' ? end : startDate.toISOString().slice(0, 10);
        const res = await apiFetch(
          `/api/businesses/${business.id}/dashboard?branchId=${encodeURIComponent(activeBranchId)}&startDate=${start}&endDate=${end}`
        );
        if (active) setData(res);
      } catch (err: any) {
        if (active) setError(err?.message || 'Gagal memuat ringkasan.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [apiFetch, business.id, activeBranchId, period]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-lg" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-md text-sm text-red-700 dark:text-red-300">
        {error || 'Data ringkasan tidak tersedia.'}
      </div>
    );
  }

  const s = data.summary;
  const maxTrendRev = Math.max(1, ...(data.dailyTrend || []).map((d: any) => d.revenue));
  const totalPayAmount = Math.max(
    1,
    (data.paymentBreakdown || []).reduce((acc: number, p: any) => acc + p.amount, 0)
  );

  return (
    <div className="space-y-8 max-w-7xl">
      {/* Header & Period Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Ringkasan Kinerja Usaha
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Data transaksi dan stok langsung dari database PostgreSQL.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
          {[
            { id: 'today', label: 'Hari Ini' },
            { id: '7d', label: '7 Hari' },
            { id: '30d', label: '30 Hari' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id as any)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                period === opt.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Strip - Hairline dividers, NOT separate cards */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Penjualan Hari Ini</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatRupiah(s.todayRevenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatNumberId(s.todayCount)} transaksi hari ini
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Omzet Periode</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatRupiah(s.totalRevenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatNumberId(s.totalTransactions)} transaksi · Diskon {formatRupiah(s.totalDiscount)}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Laba Kotor &amp; Bersih</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {s.grossProfit !== null ? formatRupiah(s.grossProfit) : 'Data modal belum cukup'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {s.netProfit !== null
              ? `Laba Bersih ${formatRupiah(s.netProfit)}`
              : 'Lengkapi HPP produk untuk melihat laba'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Nilai Stok &amp; Peringatan</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatRupiah(s.inventoryValuation)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {s.lowStockCount} menipis · {s.outOfStockCount} habis
          </div>
        </div>
      </section>

      {/* Secondary Financial Figures */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Penjualan Tunai</div>
          <div className="text-base font-semibold font-mono-num mt-0.5">{formatRupiah(s.cashSalesTotal)}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Penjualan Non-Tunai</div>
          <div className="text-base font-semibold font-mono-num mt-0.5">{formatRupiah(s.nonCashSalesTotal)}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Piutang Belum Lunas</div>
          <div className="text-base font-semibold font-mono-num mt-0.5 text-amber-600 dark:text-amber-400">
            {formatRupiah(s.totalReceivables)}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Hutang Pemasok</div>
          <div className="text-base font-semibold font-mono-num mt-0.5 text-red-600 dark:text-red-400">
            {formatRupiah(s.totalPayables)}
          </div>
        </div>
      </section>

      {/* Chart + Payment Methods */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Grafik Penjualan Harian
            </h3>
            <span className="text-xs text-slate-500">Dalam Rupiah (IDR)</span>
          </div>

          {data.dailyTrend.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
              <p>Belum ada transaksi penjualan pada periode ini.</p>
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="px-3 py-1.5 bg-blue-600 text-white rounded-md font-medium cursor-pointer"
              >
                Buat Transaksi Pertama
              </button>
            </div>
          ) : (
            <div className="h-52 flex items-end gap-2 pt-4">
              {data.dailyTrend.map((d: any) => {
                const heightPct = Math.max(6, Math.round((d.revenue / maxTrendRev) * 100));
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 min-w-0 group">
                    <div className="text-[10px] font-mono-num text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity truncate">
                      {formatRupiah(d.revenue)}
                    </div>
                    <div className="w-full max-w-[36px] bg-slate-100 dark:bg-slate-800 rounded-t h-36 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-blue-600 dark:bg-blue-500 rounded-t transition-all"
                        style={{ height: `${heightPct}%` }}
                        title={`${d.date}: ${formatRupiah(d.revenue)} (${d.count} transaksi)`}
                      />
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-500 truncate">
                      {d.date.slice(5)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Metode Pembayaran
          </h3>
          {data.paymentBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">Belum ada data pembayaran.</p>
          ) : (
            <div className="space-y-3">
              {data.paymentBreakdown.map((pm: any) => {
                const pct = Math.round((pm.amount / totalPayAmount) * 100);
                return (
                  <div key={pm.method} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">{pm.method}</span>
                      <span className="font-mono-num text-slate-900 dark:text-white">
                        {formatRupiah(pm.amount)} · {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 dark:bg-blue-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Pelanggan Terbaik
            </h4>
            {data.topCustomers.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada transaksi pelanggan terdaftar.</p>
            ) : (
              <div className="space-y-2">
                {data.topCustomers.map((c: any) => (
                  <div key={c.id} className="flex justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300 truncate">{c.name}</span>
                    <span className="font-mono-num font-medium">{formatRupiah(c.totalSpend)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Tables: Top Products & Low Stock + Recent Transactions */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold">Produk Terlaris</h3>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Kelola Produk
            </button>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left font-medium px-5 py-2.5">Produk</th>
                <th className="text-right font-medium px-4 py-2.5">Terjual</th>
                <th className="text-right font-medium px-5 py-2.5">Omzet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.topProducts.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-5 py-6 text-center text-slate-500">
                    Belum ada produk terjual.
                  </td>
                </tr>
              ) : (
                data.topProducts.map((p: any, i: number) => (
                  <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-white">{p.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num">{formatNumberId(p.qty)}</td>
                    <td className="px-5 py-2.5 text-right font-mono-num font-medium">{formatRupiah(p.revenue)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold">Peringatan Stok Menipis &amp; Habis</h3>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Lihat Stok
            </button>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left font-medium px-5 py-2.5">Produk</th>
                <th className="text-right font-medium px-4 py-2.5">Sisa Stok</th>
                <th className="text-right font-medium px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.lowStockItems.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-5 py-6 text-center text-slate-500">
                    Semua stok produk berada di atas batas minimum.
                  </td>
                </tr>
              ) : (
                data.lowStockItems.map((item: any) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-white">{item.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {item.stock} {item.unit}
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      <span className={item.stock <= 0 ? 'text-red-600 dark:text-red-400 font-medium' : 'text-amber-600 dark:text-amber-400 font-medium'}>
                        {item.stock <= 0 ? 'Habis' : 'Menipis'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Transactions & Audit Trail */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold">Transaksi Terbaru</h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Semua Transaksi
            </button>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left font-medium px-5 py-2.5">Nomor</th>
                <th className="text-left font-medium px-4 py-2.5">Waktu</th>
                <th className="text-right font-medium px-5 py-2.5">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentSales.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-5 py-6 text-center text-slate-500">
                    Belum ada transaksi.
                  </td>
                </tr>
              ) : (
                data.recentSales.map((sale: any) => (
                  <tr key={sale.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-2.5 font-mono-num font-medium">{sale.transactionNumber}</td>
                    <td className="px-4 py-2.5 text-slate-500">{formatDateTimeId(sale.createdAt)}</td>
                    <td className="px-5 py-2.5 text-right font-mono-num font-semibold">
                      {formatRupiah(sale.grandTotal)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h3 className="font-display text-sm font-semibold mb-3">Aktivitas Terbaru</h3>
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {data.recentActivities.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada log aktivitas.</p>
            ) : (
              data.recentActivities.map((log: any) => (
                <div key={log.id} className="flex items-start justify-between gap-3 text-xs border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {log.actorName || 'Sistem'} · {log.action}
                    </div>
                    <div className="text-slate-500 truncate">{log.entity}</div>
                  </div>
                  <div className="text-[11px] text-slate-400 shrink-0 font-mono-num">
                    {formatDateTimeId(log.createdAt)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
