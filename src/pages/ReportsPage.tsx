import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatNumberId, formatRupiah, todayIsoJakarta } from '../shared/format.ts';
import { Icon } from '../components/Icon.tsx';

interface ReportsPageProps {
  business: BusinessSummary;
  activeBranchId: string;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ business, activeBranchId }) => {
  const { apiFetch } = useAuth();
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(todayIsoJakarta());
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(
        `/api/businesses/${business.id}/dashboard?branchId=${encodeURIComponent(activeBranchId)}&startDate=${startDate}&endDate=${endDate}`
      );
      setReport(res);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, business.id, activeBranchId, startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      ['Tanggal', 'Jumlah Transaksi', 'Omzet (IDR)', 'Estimasi Laba Kotor (IDR)'],
      ...(report.dailyTrend || []).map((d: any) => [d.date, d.count, d.revenue, d.profit]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-${business.name.toLowerCase().replace(/\s+/g, '-')}-${startDate}_${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = report?.summary;

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
          />
          <span className="text-slate-400">s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
          >
            <Icon name="print" className="text-[16px]" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
          >
            <Icon name="download" className="text-[16px]" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      {loading || !s ? (
        <div className="p-8 text-center text-xs text-slate-500">Menyusun laporan dari database...</div>
      ) : (
        <>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-5">
              <div className="text-xs text-slate-500">Total Penjualan</div>
              <div className="text-xl font-bold font-mono-num mt-1">{formatRupiah(s.totalRevenue)}</div>
              <div className="text-xs text-slate-500 mt-1">{formatNumberId(s.totalTransactions)} transaksi</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Laba Kotor</div>
              <div className="text-xl font-bold font-mono-num mt-1">
                {s.grossProfit !== null ? formatRupiah(s.grossProfit) : 'Data HPP belum cukup'}
              </div>
              <div className="text-xs text-slate-500 mt-1">Pajak: {formatRupiah(s.totalTax)}</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Total Pengeluaran</div>
              <div className="text-xl font-bold font-mono-num mt-1 text-red-600">{formatRupiah(s.totalExpenses)}</div>
              <div className="text-xs text-slate-500 mt-1">
                Laba Bersih: {s.netProfit !== null ? formatRupiah(s.netProfit) : '-'}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Valuasi Persediaan</div>
              <div className="text-xl font-bold font-mono-num mt-1">{formatRupiah(s.inventoryValuation)}</div>
              <div className="text-xs text-slate-500 mt-1">Piutang: {formatRupiah(s.totalReceivables)}</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">Rekap Penjualan Harian</h3>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left px-5 py-2.5 font-medium">Tanggal</th>
                  <th className="text-right px-4 py-2.5 font-medium">Transaksi</th>
                  <th className="text-right px-5 py-2.5 font-medium">Total Omzet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(report.dailyTrend || []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-5 py-6 text-center text-slate-500">
                      Tidak ada transaksi pada rentang tanggal ini.
                    </td>
                  </tr>
                ) : (
                  report.dailyTrend.map((d: any) => (
                    <tr key={d.date}>
                      <td className="px-5 py-2.5 font-mono-num">{d.date}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num">{formatNumberId(d.count)}</td>
                      <td className="px-5 py-2.5 text-right font-mono-num font-semibold">
                        {formatRupiah(d.revenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
