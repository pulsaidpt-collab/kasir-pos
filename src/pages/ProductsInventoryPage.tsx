import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatDateTimeId, formatNumberId, formatRupiah } from '../shared/format.ts';
import { Icon } from '../components/Icon.tsx';

interface ProductsInventoryPageProps {
  business: BusinessSummary;
  activeBranchId: string;
}

export const ProductsInventoryPage: React.FC<ProductsInventoryPageProps> = ({
  business,
  activeBranchId,
}) => {
  const { apiFetch } = useAuth();
  const branchId = activeBranchId === 'all' ? business.branches[0]?.id : activeBranchId;
  const [selectedWhId, setSelectedWhId] = useState(business.warehouses[0]?.id || '');

  const [tab, setTab] = useState<'products' | 'movements' | 'transfer'>('products');
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [showProdModal, setShowProdModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState<any | null>(null);

  // Form states
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pBarcode, setPBarcode] = useState('');
  const [pType, setPType] = useState<'product' | 'service' | 'composite' | 'bundle' | 'raw_material' | 'finished_good'>('product');
  const [pCat, setPCat] = useState('');
  const [pUnit, setPUnit] = useState('pcs');
  const [pBuy, setPBuy] = useState(0);
  const [pSell, setPSell] = useState(0);
  const [pWholesale, setPWholesale] = useState(0);
  const [pMinWhQty, setPMinWhQty] = useState(5);
  const [pMinStock, setPMinStock] = useState(5);
  const [pOpenStock, setPOpenStock] = useState(0);

  const [catName, setCatName] = useState('');
  const [adjType, setAdjType] = useState<'adjustment' | 'damage' | 'expired'>('adjustment');
  const [adjDelta, setAdjDelta] = useState(0);
  const [adjNotes, setAdjNotes] = useState('');

  const [trfFromWh, setTrfFromWh] = useState(business.warehouses[0]?.id || '');
  const [trfToWh, setTrfToWh] = useState(business.warehouses[1]?.id || business.warehouses[0]?.id || '');
  const [trfProdId, setTrfProdId] = useState('');
  const [trfQty, setTrfQty] = useState(1);
  const [trfNotes, setTrfNotes] = useState('');

  const perms = new Set(business.role?.permissions || []);
  const can = (p: string) => business.isOwner || perms.has('*') || perms.has(p);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const whQ = selectedWhId ? `?warehouseId=${selectedWhId}` : '';
      const [boot, prods, movs] = await Promise.all([
        apiFetch(`/api/businesses/${business.id}/bootstrap`),
        apiFetch(`/api/businesses/${business.id}/products${whQ}`),
        can('inventory.view')
          ? apiFetch(`/api/businesses/${business.id}/inventory/movements`)
          : Promise.resolve([]),
      ]);
      setCategories(boot.categories || []);
      setProducts(prods || []);
      setMovements(movs || []);
      if (prods?.length && !trfProdId) setTrfProdId(prods[0].id);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat katalog dan stok.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, business.id, selectedWhId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !selectedWhId) return;
    try {
      await apiFetch(`/api/businesses/${business.id}/products`, {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          warehouseId: selectedWhId,
          sku: pSku.trim() || `SKU-${Date.now().toString().slice(-5)}`,
          barcode: pBarcode.trim() || undefined,
          name: pName.trim(),
          productType: pType,
          categoryId: pCat || null,
          unit: pUnit || 'pcs',
          purchasePrice: Number(pBuy) || 0,
          sellingPrice: Number(pSell) || 0,
          wholesalePrice: Number(pWholesale) || 0,
          minWholesaleQty: Number(pMinWhQty) || 1,
          minStock: Number(pMinStock) || 0,
          trackStock: pType !== 'service',
          openingStock: pType === 'service' ? 0 : Number(pOpenStock) || 0,
        }),
      });
      setShowProdModal(false);
      setPName('');
      setPSku('');
      setPBarcode('');
      setPOpenStock(0);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan produk.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      await apiFetch(`/api/businesses/${business.id}/categories`, {
        method: 'POST',
        body: JSON.stringify({ name: catName.trim() }),
      });
      setCatName('');
      setShowCatModal(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Gagal menambah kategori.');
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAdjustModal || !branchId || !selectedWhId || adjDelta === 0) return;
    try {
      await apiFetch(`/api/businesses/${business.id}/inventory/adjust`, {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          warehouseId: selectedWhId,
          productId: showAdjustModal.id,
          movementType: adjType,
          quantityDelta: Number(adjDelta),
          notes: adjNotes.trim() || 'Penyesuaian stok manual',
        }),
      });
      setShowAdjustModal(null);
      setAdjDelta(0);
      setAdjNotes('');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyesuaikan stok.');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/businesses/${business.id}/inventory/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          fromWarehouseId: trfFromWh,
          toWarehouseId: trfToWh,
          notes: trfNotes,
          items: [{ productId: trfProdId, quantity: Number(trfQty) || 1 }],
        }),
      });
      setTrfNotes('');
      setTab('movements');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Gagal memproses transfer gudang.');
    }
  };

  const filteredProducts = products.filter(
    (p) =>
      !search.trim() ||
      p.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      p.sku.toLowerCase().includes(search.trim().toLowerCase()) ||
      (p.barcode && p.barcode.toLowerCase().includes(search.trim().toLowerCase()))
  );

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
          {[
            { id: 'products', label: 'Daftar Produk & Jasa' },
            { id: 'movements', label: 'Buku Besar Stok' },
            { id: 'transfer', label: 'Transfer Gudang' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {business.warehouses.length > 0 && (
            <select
              value={selectedWhId}
              onChange={(e) => setSelectedWhId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
            >
              {business.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          )}
          {can('products.create') && (
            <>
              <button
                type="button"
                onClick={() => setShowCatModal(true)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                + Kategori
              </button>
              <button
                type="button"
                onClick={() => setShowProdModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
              >
                <Icon name="add" className="text-[16px]" />
                <span>Tambah Produk</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 rounded-md">
          {error}
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama produk, SKU, atau barcode..."
            className="w-full sm:w-80 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
          />

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left px-4 py-3 font-medium">SKU / Barcode</th>
                  <th className="text-left px-4 py-3 font-medium">Nama Produk</th>
                  <th className="text-left px-4 py-3 font-medium">Kategori</th>
                  {can('products.view_cost') && <th className="text-right px-4 py-3 font-medium">Harga Modal</th>}
                  <th className="text-right px-4 py-3 font-medium">Harga Jual</th>
                  <th className="text-right px-4 py-3 font-medium">Stok</th>
                  <th className="text-right px-4 py-3 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Memuat katalog produk...
                    </td>
                  </tr>
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Belum ada produk. Klik &ldquo;Tambah Produk&rdquo; untuk memulai.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3 font-mono-num">
                        <div>{p.sku}</div>
                        {p.barcode && <div className="text-[11px] text-slate-400">{p.barcode}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.productType === 'service' ? 'Jasa' : p.unit}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.categoryName}</td>
                      {can('products.view_cost') && (
                        <td className="px-4 py-3 text-right font-mono-num text-slate-500">
                          {formatRupiah(p.purchasePrice)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-mono-num font-semibold">
                        {formatRupiah(p.sellingPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        {p.trackStock ? (
                          <span
                            className={
                              p.stock <= 0
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : p.stock <= p.minStock
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : ''
                            }
                          >
                            {formatNumberId(p.stock)} {p.unit}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {p.trackStock && can('inventory.adjust') && (
                          <button
                            type="button"
                            onClick={() => setShowAdjustModal(p)}
                            className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            Sesuaikan Stok
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Waktu</th>
                <th className="text-left px-4 py-3 font-medium">Produk</th>
                <th className="text-left px-4 py-3 font-medium">Gudang</th>
                <th className="text-left px-4 py-3 font-medium">Jenis Mutasi</th>
                <th className="text-right px-4 py-3 font-medium">Perubahan</th>
                <th className="text-right px-4 py-3 font-medium">Saldo Akhir</th>
                <th className="text-left px-4 py-3 font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Belum ada riwayat mutasi stok.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-mono-num text-slate-500">{formatDateTimeId(m.createdAt)}</td>
                    <td className="px-4 py-2.5 font-medium">{m.productName}</td>
                    <td className="px-4 py-2.5 text-slate-500">{m.warehouseName}</td>
                    <td className="px-4 py-2.5">{m.movementType}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono-num font-semibold ${
                        m.quantityDelta > 0 ? 'text-emerald-600' : 'text-red-600'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num">{m.balanceAfter}</td>
                    <td className="px-4 py-2.5 text-slate-500">{m.notes || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'transfer' && (
        <form
          onSubmit={handleTransfer}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 max-w-xl space-y-4 text-xs"
        >
          <h3 className="font-display text-sm font-semibold">Transfer Stok Antar Gudang</h3>
          {business.warehouses.length < 2 ? (
            <p className="text-slate-500">
              Tambahkan minimal 2 gudang di menu Pengaturan &gt; Cabang &amp; Gudang untuk melakukan transfer stok.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 text-slate-500">Gudang Asal</label>
                  <select
                    value={trfFromWh}
                    onChange={(e) => setTrfFromWh(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    {business.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Gudang Tujuan</label>
                  <select
                    value={trfToWh}
                    onChange={(e) => setTrfToWh(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    {business.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block mb-1 text-slate-500">Produk</label>
                  <select
                    value={trfProdId}
                    onChange={(e) => setTrfProdId(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    {products.filter((p) => p.trackStock).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stok: {p.stock})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-slate-500">Jumlah</label>
                  <input
                    type="number"
                    min={1}
                    value={trfQty}
                    onChange={(e) => setTrfQty(Math.max(1, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Catatan</label>
                <input
                  type="text"
                  value={trfNotes}
                  onChange={(e) => setTrfNotes(e.target.value)}
                  placeholder="Alasan pemindahan stok..."
                  className="w-full px-2.5 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white rounded-md font-medium cursor-pointer"
              >
                Proses Transfer Stok
              </button>
            </>
          )}
        </form>
      )}

      {/* Add Product Modal */}
      {showProdModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateProduct}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">Tambah Produk / Jasa Baru</h3>
              <button type="button" onClick={() => setShowProdModal(false)} className="cursor-pointer">
                <Icon name="close" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block mb-1 text-slate-500">Nama Produk / Layanan *</label>
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">SKU (Opsional, otomatis jika kosong)</label>
                <input
                  type="text"
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Barcode</label>
                <input
                  type="text"
                  value={pBarcode}
                  onChange={(e) => setPBarcode(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Jenis Item</label>
                <select
                  value={pType}
                  onChange={(e) => setPType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                >
                  <option value="product">Produk Fisik</option>
                  <option value="service">Layanan / Jasa (Tanpa Stok)</option>
                  <option value="finished_good">Produk Jadi</option>
                  <option value="raw_material">Bahan Baku</option>
                  <option value="bundle">Paket / Bundling</option>
                  <option value="composite">Produk Komposit</option>
                </select>
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Kategori</label>
                <select
                  value={pCat}
                  onChange={(e) => setPCat(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                >
                  <option value="">Tanpa Kategori</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Harga Modal / HPP (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={pBuy}
                  onChange={(e) => setPBuy(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Harga Jual (Rp) *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={pSell}
                  onChange={(e) => setPSell(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Harga Grosir (Opsional)</label>
                <input
                  type="number"
                  min={0}
                  value={pWholesale}
                  onChange={(e) => setPWholesale(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Min. Qty Grosir</label>
                <input
                  type="number"
                  min={1}
                  value={pMinWhQty}
                  onChange={(e) => setPMinWhQty(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Satuan</label>
                <input
                  type="text"
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              {pType !== 'service' && (
                <>
                  <div>
                    <label className="block mb-1 text-slate-500">Stok Awal</label>
                    <input
                      type="number"
                      min={0}
                      value={pOpenStock}
                      onChange={(e) => setPOpenStock(Number(e.target.value))}
                      className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-slate-500">Batas Stok Menipis</label>
                    <input
                      type="number"
                      min={0}
                      value={pMinStock}
                      onChange={(e) => setPMinStock(Number(e.target.value))}
                      className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </div>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowProdModal(false)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white rounded-md font-medium cursor-pointer"
              >
                Simpan Produk
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Category Modal */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCategory}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-sm p-5 space-y-4 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">Tambah Kategori Baru</h3>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Nama kategori..."
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCatModal(false)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {showAdjustModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustStock}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-6 space-y-4 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">
              Penyesuaian Stok · {showAdjustModal.name}
            </h3>
            <p className="text-slate-500">
              Stok saat ini: <strong className="font-mono-num">{showAdjustModal.stock} {showAdjustModal.unit}</strong>
            </p>
            <div>
              <label className="block mb-1 text-slate-500">Jenis Penyesuaian</label>
              <select
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as any)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                <option value="adjustment">Penyesuaian / Opname (+/-)</option>
                <option value="damage">Barang Rusak (Kurangi)</option>
                <option value="expired">Kadaluarsa (Kurangi)</option>
              </select>
            </div>
            <div>
              <label className="block mb-1 text-slate-500">Selisih Jumlah (gunakan minus untuk mengurangi)</label>
              <input
                type="number"
                required
                value={adjDelta}
                onChange={(e) => setAdjDelta(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
            <div>
              <label className="block mb-1 text-slate-500">Catatan</label>
              <input
                type="text"
                value={adjNotes}
                onChange={(e) => setAdjNotes(e.target.value)}
                placeholder="Alasan penyesuaian stok..."
                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdjustModal(null)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Catat Mutasi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
