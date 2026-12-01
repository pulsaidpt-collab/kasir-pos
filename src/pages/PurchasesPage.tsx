import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatDateTimeId, formatRupiah } from '../shared/format.ts';
import { Icon } from '../components/Icon.tsx';

interface PurchasesPageProps {
  business: BusinessSummary;
  activeBranchId: string;
}

export const PurchasesPage: React.FC<PurchasesPageProps> = ({ business, activeBranchId }) => {
  const { apiFetch } = useAuth();
  const branchId = activeBranchId === 'all' ? business.branches[0]?.id : activeBranchId;
  const warehouseId =
    business.warehouses.find((w) => w.branchId === branchId)?.id || business.warehouses[0]?.id;

  const [tab, setTab] = useState<'po' | 'suppliers'>('po');
  const [purchases, setPurchases] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [showPoModal, setShowPoModal] = useState(false);
  const [showSupModal, setShowSupModal] = useState(false);

  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddr, setSupAddr] = useState('');

  const [poSupplierId, setPoSupplierId] = useState('');
  const [poProductId, setPoProductId] = useState('');
  const [poQty, setPoQty] = useState(10);
  const [poCost, setPoCost] = useState(0);
  const [poPaid, setPoPaid] = useState(0);
  const [poReceiveNow, setPoReceiveNow] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [poList, supList, prodList] = await Promise.all([
        apiFetch(`/api/businesses/${business.id}/purchases`),
        apiFetch(`/api/businesses/${business.id}/suppliers`),
        apiFetch(`/api/businesses/${business.id}/products`),
      ]);
      setPurchases(poList || []);
      setSuppliers(supList || []);
      setProducts(prodList || []);
      if (supList?.length && !poSupplierId) setPoSupplierId(supList[0].id);
      if (prodList?.length && !poProductId) {
        setPoProductId(prodList[0].id);
        setPoCost(prodList[0].purchasePrice || 0);
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat data pembelian.');
    }
  }, [apiFetch, business.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/businesses/${business.id}/suppliers`, {
        method: 'POST',
        body: JSON.stringify({
          name: supName,
          contactPerson: supContact,
          phone: supPhone,
          address: supAddr,
        }),
      });
      setSupName('');
      setSupContact('');
      setSupPhone('');
      setSupAddr('');
      setShowSupModal(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan pemasok.');
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !warehouseId || !poSupplierId || !poProductId) return;
    try {
      await apiFetch(`/api/businesses/${business.id}/purchases`, {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          warehouseId,
          supplierId: poSupplierId,
          paidTotal: Number(poPaid) || 0,
          receiveImmediately: poReceiveNow,
          items: [{ productId: poProductId, quantity: Number(poQty) || 1, unitCost: Number(poCost) || 0 }],
        }),
      });
      setShowPoModal(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat PO.');
    }
  };

  const handleReceivePo = async (poId: string) => {
    try {
      await apiFetch(`/api/businesses/${business.id}/purchases/${poId}/receive`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Gagal menerima barang.');
    }
  };

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
          <button
            type="button"
            onClick={() => setTab('po')}
            className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              tab === 'po' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
            }`}
          >
            Pembelian (PO)
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              tab === 'suppliers' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
            }`}
          >
            Daftar Pemasok ({suppliers.length})
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowSupModal(true)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
          >
            + Pemasok
          </button>
          <button
            type="button"
            onClick={() => setShowPoModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
          >
            <Icon name="add" className="text-[16px]" />
            <span>Buat Pembelian</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 rounded-md">
          {error}
        </div>
      )}

      {tab === 'po' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">No. PO</th>
                <th className="text-left px-4 py-3 font-medium">Tanggal</th>
                <th className="text-left px-4 py-3 font-medium">Pemasok</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Total</th>
                <th className="text-right px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada transaksi pembelian.
                  </td>
                </tr>
              ) : (
                purchases.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 font-mono-num font-medium">{po.purchaseNumber}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTimeId(po.createdAt)}</td>
                    <td className="px-4 py-3">{po.supplierName}</td>
                    <td className="px-4 py-3">
                      <span className={po.status === 'received' ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>
                        {po.status === 'received' ? 'Diterima' : 'Dipesan'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">
                      {formatRupiah(po.grandTotal)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {po.status === 'ordered' && (
                        <button
                          type="button"
                          onClick={() => handleReceivePo(po.id)}
                          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Terima Barang
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Nama Pemasok</th>
                <th className="text-left px-4 py-3 font-medium">Kontak</th>
                <th className="text-left px-4 py-3 font-medium">Telepon</th>
                <th className="text-right px-4 py-3 font-medium">Saldo Hutang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {suppliers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    Belum ada pemasok terdaftar.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-medium">{s.name}</td>
                    <td className="px-4 py-3 text-slate-500">{s.contactPerson || '-'}</td>
                    <td className="px-4 py-3 font-mono-num">{s.phone || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold text-red-600">
                      {formatRupiah(s.payableBalance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {showPoModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePo}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-6 space-y-4 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">Buat Purchase Order (Pembelian)</h3>
            <div>
              <label className="block mb-1 text-slate-500">Pemasok *</label>
              <select
                required
                value={poSupplierId}
                onChange={(e) => setPoSupplierId(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 text-slate-500">Produk *</label>
              <select
                required
                value={poProductId}
                onChange={(e) => {
                  setPoProductId(e.target.value);
                  const prod = products.find((p) => p.id === e.target.value);
                  if (prod) setPoCost(prod.purchasePrice || 0);
                }}
                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 text-slate-500">Jumlah</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={poQty}
                  onChange={(e) => setPoQty(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Harga Beli Satuan (Rp)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={poCost}
                  onChange={(e) => setPoCost(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>
            <div>
              <label className="block mb-1 text-slate-500">
                Jumlah Dibayar Sekarang (Rp) — Sisa masuk Hutang Pemasok
              </label>
              <input
                type="number"
                min={0}
                value={poPaid}
                onChange={(e) => setPoPaid(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={poReceiveNow}
                onChange={(e) => setPoReceiveNow(e.target.checked)}
              />
              <span>Langsung terima barang ke stok gudang</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPoModal(false)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan Pembelian
              </button>
            </div>
          </form>
        </div>
      )}

      {showSupModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSupplier}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-6 space-y-3 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">Tambah Pemasok Baru</h3>
            <input
              type="text"
              required
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              placeholder="Nama perusahaan / pemasok *"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={supContact}
              onChange={(e) => setSupContact(e.target.value)}
              placeholder="Nama narahubung"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              placeholder="Nomor telepon"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={supAddr}
              onChange={(e) => setSupAddr(e.target.value)}
              placeholder="Alamat"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSupModal(false)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan Pemasok
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
