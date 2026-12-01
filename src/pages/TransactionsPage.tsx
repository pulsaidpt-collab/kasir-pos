import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatDateTimeId, formatRupiah } from '../shared/format.ts';
import { ReceiptPreviewModal, type ReceiptData } from '../components/ReceiptPreviewModal.tsx';
import { Icon } from '../components/Icon.tsx';

interface TransactionsPageProps {
  business: BusinessSummary;
  activeBranchId: string;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  completed: { label: 'Selesai', color: 'text-emerald-600 dark:text-emerald-400' },
  partial: { label: 'Sebagian Dibayar', color: 'text-amber-600 dark:text-amber-400' },
  credit: { label: 'Hutang / Piutang', color: 'text-amber-600 dark:text-amber-400' },
  partial_refund: { label: 'Dikembalikan Sebagian', color: 'text-orange-600 dark:text-orange-400' },
  refunded: { label: 'Dikembalikan', color: 'text-red-600 dark:text-red-400' },
  voided: { label: 'Dibatalkan', color: 'text-slate-500' },
};

export const TransactionsPage: React.FC<TransactionsPageProps> = ({ business, activeBranchId }) => {
  const { apiFetch } = useAuth();
  const [sales, setSales] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selectedSale, setSelectedSale] = useState<any | null>(null);
  const [receiptModal, setReceiptModal] = useState<ReceiptData | null>(null);
  const [reverseModal, setReverseModal] = useState<{ sale: any; mode: 'refund' | 'void' } | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const perms = new Set(business.role?.permissions || []);
  const can = (p: string) => business.isOwner || perms.has('*') || perms.has(p);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await apiFetch(
        `/api/businesses/${business.id}/sales?branchId=${encodeURIComponent(activeBranchId)}&status=${statusFilter}`
      );
      setSales(rows || []);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat transaksi.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, business.id, activeBranchId, statusFilter]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseModal || !reason.trim()) return;
    try {
      await apiFetch(`/api/businesses/${business.id}/sales/${reverseModal.sale.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ mode: reverseModal.mode, reason: reason.trim() }),
      });
      setReverseModal(null);
      setReason('');
      setSelectedSale(null);
      await loadSales();
    } catch (err: any) {
      setError(err?.message || 'Gagal memproses pengembalian.');
    }
  };

  const filtered = sales.filter(
    (s) =>
      !search.trim() ||
      s.transactionNumber.toLowerCase().includes(search.trim().toLowerCase()) ||
      (s.notes && s.notes.toLowerCase().includes(search.trim().toLowerCase()))
  );

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nomor transaksi atau catatan..."
          className="w-full sm:w-80 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
        >
          <option value="all">Semua Status</option>
          <option value="completed">Selesai</option>
          <option value="partial">Sebagian Dibayar</option>
          <option value="credit">Hutang / Piutang</option>
          <option value="refunded">Dikembalikan</option>
          <option value="voided">Dibatalkan</option>
        </select>
      </div>

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 rounded-md">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="text-left px-4 py-3 font-medium">No. Transaksi</th>
              <th className="text-left px-4 py-3 font-medium">Waktu</th>
              <th className="text-left px-4 py-3 font-medium">Pembayaran</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-right px-4 py-3 font-medium">Total</th>
              <th className="text-right px-4 py-3 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Memuat riwayat transaksi...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Belum ada transaksi yang sesuai.
                </td>
              </tr>
            ) : (
              filtered.map((s) => {
                const st = STATUS_LABELS[s.status] || { label: s.status, color: '' };
                return (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 font-mono-num font-medium">{s.transactionNumber}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTimeId(s.createdAt)}</td>
                    <td className="px-4 py-3">
                      {(s.payments || []).map((p: any) => p.paymentMethodName).join(', ') || '-'}
                    </td>
                    <td className={`px-4 py-3 font-medium ${st.color}`}>{st.label}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">
                      {formatRupiah(s.grandTotal)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedSale(s)}
                        className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Detail
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReceiptModal({
                            transactionNumber: s.transactionNumber,
                            createdAt: s.createdAt,
                            subtotal: s.subtotal,
                            discountTotal: s.discountTotal,
                            taxTotal: s.taxTotal,
                            grandTotal: s.grandTotal,
                            paidTotal: s.paidTotal,
                            changeTotal: s.changeTotal,
                            notes: s.notes,
                            status: s.status,
                            items: s.items || [],
                            payments: s.payments || [],
                          })
                        }
                        className="text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                      >
                        Struk
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Sale Detail Modal */}
      {selectedSale && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold font-mono-num">
                  {selectedSale.transactionNumber}
                </h3>
                <p className="text-xs text-slate-500">{formatDateTimeId(selectedSale.createdAt)}</p>
              </div>
              <button type="button" onClick={() => setSelectedSale(null)} className="cursor-pointer">
                <Icon name="close" />
              </button>
            </div>

            <div className="border-y border-slate-200 dark:border-slate-800 py-3 space-y-2 text-xs">
              {(selectedSale.items || []).map((it: any) => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.productName} ({it.quantity} {it.unit} x {formatRupiah(it.unitPrice)})
                  </span>
                  <span className="font-mono-num font-medium">{formatRupiah(it.lineTotal)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="font-mono-num">{formatRupiah(selectedSale.subtotal)}</span>
              </div>
              {selectedSale.discountTotal > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Diskon</span>
                  <span className="font-mono-num">-{formatRupiah(selectedSale.discountTotal)}</span>
                </div>
              )}
              {selectedSale.taxTotal > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Pajak</span>
                  <span className="font-mono-num">{formatRupiah(selectedSale.taxTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-1">
                <span>Total Akhir</span>
                <span className="font-mono-num">{formatRupiah(selectedSale.grandTotal)}</span>
              </div>
            </div>

            {selectedSale.status !== 'refunded' && selectedSale.status !== 'voided' && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                {can('pos.refund') && (
                  <button
                    type="button"
                    onClick={() => setReverseModal({ sale: selectedSale, mode: 'refund' })}
                    className="px-3 py-1.5 text-xs font-medium border border-amber-300 text-amber-700 dark:text-amber-300 rounded-md cursor-pointer"
                  >
                    Pengembalian (Refund)
                  </button>
                )}
                {can('pos.void') && (
                  <button
                    type="button"
                    onClick={() => setReverseModal({ sale: selectedSale, mode: 'void' })}
                    className="px-3 py-1.5 text-xs font-medium border border-red-300 text-red-700 dark:text-red-300 rounded-md cursor-pointer"
                  >
                    Batalkan Transaksi (Void)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {reverseModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReverse}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-6 space-y-4"
          >
            <h3 className="font-display text-sm font-semibold">
              {reverseModal.mode === 'void' ? 'Batalkan Transaksi' : 'Pengembalian Transaksi'}
            </h3>
            <p className="text-xs text-slate-500">
              Stok barang akan dikembalikan ke gudang dan catatan pembalikan akan disimpan permanen di log audit.
            </p>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Alasan pengembalian / pembatalan..."
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReverseModal(null)}
                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs bg-red-600 text-white rounded-md font-medium cursor-pointer"
              >
                Konfirmasi
              </button>
            </div>
          </form>
        </div>
      )}

      {receiptModal && (
        <ReceiptPreviewModal
          business={business}
          receipt={receiptModal}
          onClose={() => setReceiptModal(null)}
        />
      )}
    </div>
  );
};
