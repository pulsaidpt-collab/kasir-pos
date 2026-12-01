import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatDateTimeId, formatRupiah, todayIsoJakarta } from '../shared/format.ts';

interface FinancePageProps {
  business: BusinessSummary;
  activeBranchId: string;
}

export const FinancePage: React.FC<FinancePageProps> = ({ business, activeBranchId }) => {
  const { apiFetch } = useAuth();
  const branchId = activeBranchId === 'all' ? business.branches[0]?.id : activeBranchId;
  const [tab, setTab] = useState<'cash' | 'expenses' | 'receivables' | 'payables'>('cash');
  const [data, setData] = useState<any>({ cashSessions: [], cashMovements: [], expenses: [], receivables: [], payables: [] });
  const [error, setError] = useState<string | null>(null);

  // Cash shift forms
  const [openModal, setOpenModal] = useState(false);
  const [openingBalance, setOpeningBalance] = useState(300000);
  const [closeModal, setCloseModal] = useState<any | null>(null);
  const [actualClosing, setActualClosing] = useState(0);
  const [moveModal, setMoveModal] = useState<{ sessionId: string; type: 'cash_in' | 'cash_out' } | null>(null);
  const [moveAmt, setMoveAmt] = useState(0);
  const [moveDesc, setMoveDesc] = useState('');

  // Expense form
  const [expModal, setExpModal] = useState(false);
  const [expCat, setExpCat] = useState('Operasional');
  const [expDesc, setExpDesc] = useState('');
  const [expAmt, setExpAmt] = useState(0);
  const [expMethod, setExpMethod] = useState('Tunai');
  const [expDate, setExpDate] = useState(todayIsoJakarta());

  // Debt payment modal
  const [debtModal, setDebtModal] = useState<{ kind: 'rec' | 'pay'; row: any } | null>(null);
  const [debtAmt, setDebtAmt] = useState(0);
  const [debtMethod, setDebtMethod] = useState('Tunai');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/businesses/${business.id}/finance`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat data keuangan.');
    }
  }, [apiFetch, business.id]);

  useEffect(() => {
    load();
  }, [load]);

  const activeShift = (data.cashSessions || []).find((s: any) => s.status === 'open');

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) return;
    try {
      await apiFetch(`/api/businesses/${business.id}/finance/cash-sessions/open`, {
        method: 'POST',
        body: JSON.stringify({ branchId, openingBalance: Number(openingBalance) || 0 }),
      });
      setOpenModal(false);
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleCashMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveModal) return;
    try {
      await apiFetch(`/api/businesses/${business.id}/finance/cash-sessions/${moveModal.sessionId}/movement`, {
        method: 'POST',
        body: JSON.stringify({ type: moveModal.type, amount: Number(moveAmt) || 0, description: moveDesc }),
      });
      setMoveModal(null);
      setMoveAmt(0);
      setMoveDesc('');
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeModal) return;
    try {
      await apiFetch(`/api/businesses/${business.id}/finance/cash-sessions/${closeModal.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ actualClosingBalance: Number(actualClosing) || 0 }),
      });
      setCloseModal(null);
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/businesses/${business.id}/finance/expenses`, {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          category: expCat,
          description: expDesc,
          amount: Number(expAmt) || 0,
          paymentMethod: expMethod,
          expenseDate: expDate,
        }),
      });
      setExpDesc('');
      setExpAmt(0);
      setExpModal(false);
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handlePayDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtModal) return;
    try {
      const endpoint =
        debtModal.kind === 'rec'
          ? `/api/businesses/${business.id}/finance/receivables/${debtModal.row.id}/pay`
          : `/api/businesses/${business.id}/finance/payables/${debtModal.row.id}/pay`;
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(debtAmt) || 0, paymentMethod: debtMethod }),
      });
      setDebtModal(null);
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
          {[
            { id: 'cash', label: 'Manajemen Kas & Shift' },
            { id: 'expenses', label: 'Pengeluaran' },
            { id: 'receivables', label: `Piutang (${(data.receivables || []).filter((r: any) => r.status !== 'paid').length})` },
            { id: 'payables', label: `Hutang (${(data.payables || []).filter((p: any) => p.status !== 'paid').length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                tab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {tab === 'cash' && !activeShift && (
            <button
              type="button"
              onClick={() => setOpenModal(true)}
              className="px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
            >
              Buka Shift Kasir
            </button>
          )}
          {tab === 'expenses' && (
            <button
              type="button"
              onClick={() => setExpModal(true)}
              className="px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
            >
              + Catat Pengeluaran
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 rounded-md">
          {error}
        </div>
      )}

      {tab === 'cash' && (
        <div className="space-y-6">
          {activeShift && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  Shift Kasir Sedang Aktif · Dibuka {formatDateTimeId(activeShift.openedAt)}
                </div>
                <div className="flex flex-wrap gap-6 pt-1 text-xs">
                  <div>
                    <span className="text-slate-500">Modal Awal: </span>
                    <strong className="font-mono-num">{formatRupiah(activeShift.openingBalance)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Saldo Kas Sistem (Expected): </span>
                    <strong className="font-mono-num text-blue-600 dark:text-blue-400">
                      {formatRupiah(activeShift.expectedClosingBalance)}
                    </strong>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setMoveModal({ sessionId: activeShift.id, type: 'cash_in' })}
                  className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                >
                  + Kas Masuk
                </button>
                <button
                  type="button"
                  onClick={() => setMoveModal({ sessionId: activeShift.id, type: 'cash_out' })}
                  className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                >
                  - Kas Keluar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActualClosing(activeShift.expectedClosingBalance);
                    setCloseModal(activeShift);
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-md cursor-pointer"
                >
                  Tutup Shift &amp; Rekonsiliasi
                </button>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left px-4 py-3 font-medium">Waktu Buka</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-right px-4 py-3 font-medium">Modal Awal</th>
                  <th className="text-right px-4 py-3 font-medium">Expected Cash</th>
                  <th className="text-right px-4 py-3 font-medium">Actual Cash</th>
                  <th className="text-right px-4 py-3 font-medium">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.cashSessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Belum ada riwayat shift kasir.
                    </td>
                  </tr>
                ) : (
                  data.cashSessions.map((s: any) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3 font-mono-num">{formatDateTimeId(s.openedAt)}</td>
                      <td className="px-4 py-3">{s.status === 'open' ? 'Aktif' : 'Ditutup'}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatRupiah(s.openingBalance)}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatRupiah(s.expectedClosingBalance)}</td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        {s.actualClosingBalance !== null ? formatRupiah(s.actualClosingBalance) : '-'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono-num font-semibold ${
                          s.discrepancy && s.discrepancy < 0
                            ? 'text-red-600'
                            : s.discrepancy && s.discrepancy > 0
                            ? 'text-emerald-600'
                            : ''
                        }`}
                      >
                        {s.discrepancy !== null ? formatRupiah(s.discrepancy) : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Tanggal</th>
                <th className="text-left px-4 py-3 font-medium">Kategori</th>
                <th className="text-left px-4 py-3 font-medium">Keterangan</th>
                <th className="text-left px-4 py-3 font-medium">Metode</th>
                <th className="text-right px-4 py-3 font-medium">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.expenses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Belum ada catatan pengeluaran.
                  </td>
                </tr>
              ) : (
                data.expenses.map((ex: any) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3 font-mono-num">{ex.expenseDate}</td>
                    <td className="px-4 py-3 font-medium">{ex.category}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{ex.description}</td>
                    <td className="px-4 py-3">{ex.paymentMethod}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold text-red-600">
                      {formatRupiah(ex.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'receivables' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Pelanggan</th>
                <th className="text-left px-4 py-3 font-medium">Jatuh Tempo</th>
                <th className="text-right px-4 py-3 font-medium">Total Piutang</th>
                <th className="text-right px-4 py-3 font-medium">Terbayar</th>
                <th className="text-right px-4 py-3 font-medium">Sisa</th>
                <th className="text-right px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.receivables.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada catatan piutang pelanggan.
                  </td>
                </tr>
              ) : (
                data.receivables.map((r: any) => {
                  const rem = r.totalAmount - r.paidAmount;
                  return (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-medium">{r.customerName}</td>
                      <td className="px-4 py-3 font-mono-num">{r.dueDate || '-'}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatRupiah(r.totalAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatRupiah(r.paidAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono-num font-semibold text-amber-600">
                        {formatRupiah(rem)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {r.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => {
                              setDebtAmt(rem);
                              setDebtModal({ kind: 'rec', row: r });
                            }}
                            className="text-blue-600 hover:underline cursor-pointer"
                          >
                            Terima Pembayaran
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'payables' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Pemasok</th>
                <th className="text-left px-4 py-3 font-medium">Jatuh Tempo</th>
                <th className="text-right px-4 py-3 font-medium">Total Hutang</th>
                <th className="text-right px-4 py-3 font-medium">Terbayar</th>
                <th className="text-right px-4 py-3 font-medium">Sisa</th>
                <th className="text-right px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.payables.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada catatan hutang pemasok.
                  </td>
                </tr>
              ) : (
                data.payables.map((p: any) => {
                  const rem = p.totalAmount - p.paidAmount;
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-medium">{p.supplierName}</td>
                      <td className="px-4 py-3 font-mono-num">{p.dueDate || '-'}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatRupiah(p.totalAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatRupiah(p.paidAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono-num font-semibold text-red-600">
                        {formatRupiah(rem)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => {
                              setDebtAmt(rem);
                              setDebtModal({ kind: 'pay', row: p });
                            }}
                            className="text-blue-600 hover:underline cursor-pointer"
                          >
                            Bayar Hutang
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      {openModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleOpenShift}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-sm p-6 space-y-4 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">Buka Shift Kasir</h3>
            <div>
              <label className="block mb-1 text-slate-500">Modal Awal Laci Kas (Rp)</label>
              <input
                type="number"
                min={0}
                required
                value={openingBalance}
                onChange={(e) => setOpeningBalance(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpenModal(false)} className="px-3 py-1.5 border rounded-md cursor-pointer">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Buka Shift
              </button>
            </div>
          </form>
        </div>
      )}

      {moveModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCashMove}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-sm p-6 space-y-3 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">
              {moveModal.type === 'cash_in' ? 'Catat Kas Masuk' : 'Catat Kas Keluar'}
            </h3>
            <input
              type="number"
              min={1}
              required
              value={moveAmt}
              onChange={(e) => setMoveAmt(Number(e.target.value))}
              placeholder="Nominal (Rp)"
              className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              required
              value={moveDesc}
              onChange={(e) => setMoveDesc(e.target.value)}
              placeholder="Keterangan..."
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMoveModal(null)} className="px-3 py-1.5 border rounded-md cursor-pointer">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {closeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCloseShift}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-sm p-6 space-y-4 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">Tutup Shift &amp; Rekonsiliasi Kas</h3>
            <div className="flex justify-between">
              <span className="text-slate-500">Expected Cash (Sistem)</span>
              <span className="font-mono-num font-semibold">{formatRupiah(closeModal.expectedClosingBalance)}</span>
            </div>
            <div>
              <label className="block mb-1 text-slate-500">Uang Tunai Aktual di Laci (Rp)</label>
              <input
                type="number"
                min={0}
                required
                value={actualClosing}
                onChange={(e) => setActualClosing(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
            <div className="flex justify-between border-t pt-2">
              <span className="text-slate-500">Selisih (Discrepancy)</span>
              <span className="font-mono-num font-bold">
                {formatRupiah(actualClosing - closeModal.expectedClosingBalance)}
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCloseModal(null)} className="px-3 py-1.5 border rounded-md cursor-pointer">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-md cursor-pointer">
                Tutup Shift
              </button>
            </div>
          </form>
        </div>
      )}

      {expModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddExpense}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-6 space-y-3 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">Catat Pengeluaran Usaha</h3>
            <input
              type="text"
              required
              value={expCat}
              onChange={(e) => setExpCat(e.target.value)}
              placeholder="Kategori (contoh: Listrik, Gaji, Sewa)"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              required
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="Keterangan pengeluaran *"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                required
                value={expAmt}
                onChange={(e) => setExpAmt(Number(e.target.value))}
                placeholder="Nominal (Rp)"
                className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
            <select
              value={expMethod}
              onChange={(e) => setExpMethod(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value="Tunai">Tunai</option>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setExpModal(false)} className="px-3 py-1.5 border rounded-md cursor-pointer">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan Pengeluaran
              </button>
            </div>
          </form>
        </div>
      )}

      {debtModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handlePayDebt}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-sm p-6 space-y-3 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">
              {debtModal.kind === 'rec' ? 'Terima Pembayaran Piutang' : 'Bayar Hutang Pemasok'}
            </h3>
            <input
              type="number"
              min={1}
              required
              value={debtAmt}
              onChange={(e) => setDebtAmt(Number(e.target.value))}
              className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <select
              value={debtMethod}
              onChange={(e) => setDebtMethod(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value="Tunai">Tunai</option>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDebtModal(null)} className="px-3 py-1.5 border rounded-md cursor-pointer">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan Pembayaran
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
