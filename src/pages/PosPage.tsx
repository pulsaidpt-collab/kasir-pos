import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatRupiah } from '../shared/format.ts';
import { Icon } from '../components/Icon.tsx';
import { ReceiptPreviewModal, type ReceiptData } from '../components/ReceiptPreviewModal.tsx';

interface PosPageProps {
  business: BusinessSummary;
  activeBranchId: string;
}

interface CartItem {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  basePrice: number;
  wholesalePrice: number;
  minWholesaleQty: number;
  unitPrice: number;
  discountAmount: number;
  trackStock: boolean;
  maxStock: number;
}

export const PosPage: React.FC<PosPageProps> = ({ business, activeBranchId }) => {
  const { apiFetch, appUser } = useAuth();
  const branchId = activeBranchId === 'all' ? business.branches[0]?.id : activeBranchId;
  const warehouse =
    business.warehouses.find((w) => w.branchId === branchId) || business.warehouses[0];

  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [holds, setHolds] = useState<any[]>([]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [transactionDiscount, setTransactionDiscount] = useState(0);
  const [orderType, setOrderType] = useState('retail');
  const [notes, setNotes] = useState('');
  const [activeHoldId, setActiveHoldId] = useState<string | undefined>(undefined);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showHoldsModal, setShowHoldsModal] = useState(false);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [paymentEntries, setPaymentEntries] = useState<Array<{ methodName: string; type: string; amount: number }>>([]);
  const [allowCreditSale, setAllowCreditSale] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [receiptModal, setReceiptModal] = useState<ReceiptData | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const perms = new Set(business.role?.permissions || []);
  const can = (p: string) => business.isOwner || perms.has('*') || perms.has(p);

  const loadPosData = useCallback(async () => {
    try {
      const whParam = warehouse?.id ? `?warehouseId=${warehouse.id}` : '';
      const [boot, prodList, custList, holdList] = await Promise.all([
        apiFetch(`/api/businesses/${business.id}/bootstrap`),
        apiFetch(`/api/businesses/${business.id}/products${whParam}`),
        apiFetch(`/api/businesses/${business.id}/customers`),
        apiFetch(`/api/businesses/${business.id}/pos/holds`),
      ]);
      setCategories(boot.categories || []);
      setPaymentMethods(boot.paymentMethods || []);
      setProducts((prodList || []).filter((p: any) => p.isActive));
      setCustomers(custList || []);
      setHolds(holdList || []);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal memuat data kasir.' });
    }
  }, [apiFetch, business.id, warehouse?.id]);

  useEffect(() => {
    loadPosData();
  }, [loadPosData]);

  const addProductToCart = useCallback((prod: any) => {
    if (prod.trackStock && prod.stock <= 0) {
      setFeedback({ type: 'err', text: `Stok "${prod.name}" sedang habis.` });
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === prod.id);
      if (idx >= 0) {
        const current = prev[idx];
        const nextQty = current.quantity + 1;
        if (prod.trackStock && nextQty > prod.stock) {
          setFeedback({ type: 'err', text: `Stok "${prod.name}" tersisa ${prod.stock} ${prod.unit}.` });
          return prev;
        }
        const effectivePrice =
          current.wholesalePrice > 0 && nextQty >= current.minWholesaleQty
            ? current.wholesalePrice
            : current.unitPrice;
        const copy = [...prev];
        copy[idx] = { ...current, quantity: nextQty, unitPrice: effectivePrice };
        return copy;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          unit: prod.unit,
          quantity: 1,
          basePrice: prod.sellingPrice,
          wholesalePrice: prod.wholesalePrice || 0,
          minWholesaleQty: prod.minWholesaleQty || 1,
          unitPrice: prod.sellingPrice,
          discountAmount: 0,
          trackStock: prod.trackStock,
          maxStock: prod.stock,
        },
      ];
    });
    setFeedback({ type: 'ok', text: `Ditambahkan: ${prod.name}` });
  }, []);

  const handleBarcodeOrSearchEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exact = products.find(
      (p) => (p.barcode && p.barcode.toLowerCase() === q) || p.sku.toLowerCase() === q
    );
    if (exact) {
      e.preventDefault();
      addProductToCart(exact);
      setSearch('');
    }
  };

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => sum + Math.max(0, item.unitPrice * item.quantity - item.discountAmount), 0),
    [cart]
  );
  const discountedSubtotal = Math.max(0, subtotal - transactionDiscount);
  const taxTotal = business.taxEnabled ? Math.round((discountedSubtotal * business.taxRate) / 100) : 0;
  const grandTotal = discountedSubtotal + taxTotal;

  const openPayment = useCallback(() => {
    if (cart.length === 0) {
      setFeedback({ type: 'err', text: 'Keranjang belanja masih kosong.' });
      return;
    }
    const defaultPm = paymentMethods[0] || { name: 'Tunai', type: 'cash' };
    setPaymentEntries([{ methodName: defaultPm.name, type: defaultPm.type, amount: grandTotal }]);
    setAllowCreditSale(false);
    setShowPaymentModal(true);
  }, [cart.length, grandTotal, paymentMethods]);

  const handleHoldTransaction = useCallback(async () => {
    if (cart.length === 0 || !branchId) return;
    try {
      const custName = customers.find((c) => c.id === selectedCustomerId)?.name || 'Umum';
      await apiFetch(`/api/businesses/${business.id}/pos/holds`, {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          customerId: selectedCustomerId || null,
          label: `${custName} · ${cart.length} item (${formatRupiah(grandTotal)})`,
          cartPayload: { cart, transactionDiscount, orderType, notes },
          notes,
        }),
      });
      setCart([]);
      setTransactionDiscount(0);
      setSelectedCustomerId('');
      setNotes('');
      setActiveHoldId(undefined);
      setFeedback({ type: 'ok', text: 'Transaksi berhasil ditunda.' });
      await loadPosData();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Gagal menunda transaksi.' });
    }
  }, [apiFetch, branchId, business.id, cart, customers, grandTotal, loadPosData, notes, orderType, selectedCustomerId, transactionDiscount]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F2') {
        e.preventDefault();
        setShowCustomerModal(true);
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleHoldTransaction();
      } else if (e.key === 'F8') {
        e.preventDefault();
        openPayment();
      } else if (e.key === 'Escape') {
        setShowPaymentModal(false);
        setShowHoldsModal(false);
        setShowCustomerModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleHoldTransaction, openPayment]);

  const handleResumeHold = (hold: any) => {
    const payload = hold.cartPayload || {};
    setCart(payload.cart || []);
    setTransactionDiscount(payload.transactionDiscount || 0);
    setOrderType(payload.orderType || 'retail');
    setNotes(payload.notes || '');
    setSelectedCustomerId(hold.customerId || '');
    setActiveHoldId(hold.id);
    setShowHoldsModal(false);
    setFeedback({ type: 'ok', text: 'Transaksi tertunda dilanjutkan.' });
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !warehouse?.id) {
      setFeedback({ type: 'err', text: 'Cabang atau gudang belum dipilih.' });
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey = `pos_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await apiFetch(`/api/businesses/${business.id}/pos/checkout`, {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          warehouseId: warehouse.id,
          customerId: selectedCustomerId || null,
          orderType,
          items: cart.map((c) => ({
            productId: c.productId,
            quantity: c.quantity,
            unitPrice: c.unitPrice,
            discountAmount: c.discountAmount,
          })),
          transactionDiscount,
          payments: paymentEntries.map((p) => ({
            paymentMethodName: p.methodName,
            paymentType: p.type,
            amount: Number(p.amount) || 0,
          })),
          allowCreditSale,
          dueDate: dueDate || undefined,
          notes,
          idempotencyKey,
          heldTransactionId: activeHoldId,
        }),
      });

      const customerName = customers.find((c) => c.id === selectedCustomerId)?.name || 'Pelanggan Umum';
      setReceiptModal({
        transactionNumber: res.sale.transactionNumber,
        createdAt: res.sale.createdAt,
        cashierName: appUser?.name,
        customerName,
        subtotal: res.sale.subtotal,
        discountTotal: res.sale.discountTotal,
        taxTotal: res.sale.taxTotal,
        grandTotal: res.sale.grandTotal,
        paidTotal: res.sale.paidTotal,
        changeTotal: res.sale.changeTotal,
        notes: res.sale.notes,
        status: res.sale.status,
        items: res.items,
        payments: res.payments,
      });

      setCart([]);
      setTransactionDiscount(0);
      setSelectedCustomerId('');
      setNotes('');
      setActiveHoldId(undefined);
      setShowPaymentModal(false);
      await loadPosData();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Checkout gagal.' });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === 'all' || p.categoryId === selectedCategory;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q));
      return matchCat && matchQ;
    });
  }, [products, search, selectedCategory]);

  const paidSum = paymentEntries.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const changePreview = Math.max(0, paidSum - grandTotal);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Catalog */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Icon
                name="qr_code_scanner"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleBarcodeOrSearchEnter}
                placeholder="Cari produk atau pindai barcode (F1)..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded-md p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded cursor-pointer ${viewMode === 'grid' ? 'bg-slate-200 dark:bg-slate-800' : ''}`}
                title="Tampilan Grid"
              >
                <Icon name="grid_view" className="text-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded cursor-pointer ${viewMode === 'list' ? 'bg-slate-200 dark:bg-slate-800' : ''}`}
                title="Tampilan Daftar"
              >
                <Icon name="view_list" className="text-[18px]" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowHoldsModal(true)}
              className="px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Tertunda ({holds.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1 text-xs rounded-md cursor-pointer transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Semua Kategori
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`px-3 py-1 text-xs rounded-md cursor-pointer transition-colors ${
                  selectedCategory === c.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div
            className={`px-3.5 py-2 rounded-md text-xs border flex items-center justify-between ${
              feedback.type === 'err'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <Icon name="close" className="text-[14px]" />
            </button>
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-10 text-center text-xs text-slate-500">
            Tidak ada produk yang cocok dengan pencarian Anda.
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map((prod) => {
              const out = prod.trackStock && prod.stock <= 0;
              return (
                <button
                  key={prod.id}
                  type="button"
                  disabled={out}
                  onClick={() => addProductToCart(prod)}
                  className={`text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 transition-colors cursor-pointer ${
                    out ? 'opacity-50 cursor-not-allowed' : 'hover:border-blue-500'
                  }`}
                >
                  <div className="text-[11px] text-slate-400 font-mono-num truncate">
                    {prod.sku} · {prod.categoryName}
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-900 dark:text-white line-clamp-2">
                    {prod.name}
                  </div>
                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold font-mono-num text-blue-600 dark:text-blue-400">
                      {formatRupiah(prod.sellingPrice)}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono-num">
                      {prod.trackStock ? `Stok ${prod.stock}` : 'Jasa'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left px-4 py-2.5 font-medium">Produk</th>
                  <th className="text-right px-3 py-2.5 font-medium">Stok</th>
                  <th className="text-right px-4 py-2.5 font-medium">Harga</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProducts.map((prod) => (
                  <tr
                    key={prod.id}
                    onClick={() => addProductToCart(prod)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900 dark:text-white">{prod.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono-num">{prod.sku}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {prod.trackStock ? `${prod.stock} ${prod.unit}` : 'Jasa'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                      {formatRupiah(prod.sellingPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Right: Cart */}
      <div className="lg:col-span-5 xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold">Keranjang Transaksi</h2>
            <select
              value={orderType}
              onChange={(e) => setOrderType(e.target.value)}
              className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
            >
              <option value="retail">Penjualan Langsung</option>
              <option value="dine_in">Makan di Tempat</option>
              <option value="takeaway">Bawa Pulang</option>
              <option value="delivery">Pesan Antar</option>
              <option value="service">Layanan / Jasa</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              <option value="">Pelanggan Umum (Walk-in)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex-1 max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {cart.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Pilih produk di sebelah kiri atau pindai barcode untuk memulai transaksi.
            </div>
          ) : (
            cart.map((item, idx) => (
              <div key={item.productId} className="p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-num">
                      {formatRupiah(item.unitPrice)} / {item.unit}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Icon name="delete" className="text-[16px]" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded">
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((c, i) => (i === idx ? { ...c, quantity: c.quantity - 1 } : c))
                            .filter((c) => c.quantity > 0)
                        )
                      }
                      className="px-2 py-0.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="px-2.5 text-xs font-mono-num">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((c, i) => {
                            if (i !== idx) return c;
                            const nextQ = c.quantity + 1;
                            if (c.trackStock && nextQ > c.maxStock) return c;
                            const nextPrice =
                              c.wholesalePrice > 0 && nextQ >= c.minWholesaleQty
                                ? c.wholesalePrice
                                : c.unitPrice;
                            return { ...c, quantity: nextQ, unitPrice: nextPrice };
                          })
                        )
                      }
                      className="px-2 py-0.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  {can('pos.change_price') && (
                    <input
                      type="number"
                      min={0}
                      value={item.unitPrice}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setCart((prev) => prev.map((c, i) => (i === idx ? { ...c, unitPrice: v } : c)));
                      }}
                      className="w-24 px-2 py-0.5 text-right text-xs font-mono-num border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      title="Ubah harga satuan"
                    />
                  )}

                  <span className="text-xs font-semibold font-mono-num">
                    {formatRupiah(item.unitPrice * item.quantity - item.discountAmount)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          {can('pos.discount') && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Diskon Transaksi (Rp)</span>
              <input
                type="number"
                min={0}
                value={transactionDiscount}
                onChange={(e) => setTransactionDiscount(Math.max(0, Number(e.target.value) || 0))}
                className="w-28 px-2 py-1 text-right font-mono-num bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>
          )}

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan transaksi (opsional)..."
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded"
          />

          <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal</span>
              <span className="font-mono-num">{formatRupiah(subtotal)}</span>
            </div>
            {business.taxEnabled && (
              <div className="flex justify-between text-slate-500">
                <span>{business.taxName} ({business.taxRate}%)</span>
                <span className="font-mono-num">{formatRupiah(taxTotal)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-1">
              <span>Total Tagihan</span>
              <span className="font-mono-num">{formatRupiah(grandTotal)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              disabled={cart.length === 0 || !can('pos.hold')}
              onClick={handleHoldTransaction}
              className="py-2.5 px-3 border border-slate-300 dark:border-slate-700 rounded-md font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              Tunda (F4)
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={openPayment}
              className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium cursor-pointer disabled:opacity-50"
            >
              Bayar (F8)
            </button>
          </div>
          <div className="text-[11px] text-slate-400 text-center">
            Pintasan: F1 Cari · F2 Pelanggan · F4 Tunda · F8 Bayar
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCheckout}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Pembayaran Transaksi</h3>
              <button type="button" onClick={() => setShowPaymentModal(false)} className="cursor-pointer">
                <Icon name="close" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md flex items-center justify-between">
              <span className="text-xs text-slate-500">Total yang Harus Dibayar</span>
              <span className="text-xl font-bold font-mono-num text-blue-600 dark:text-blue-400">
                {formatRupiah(grandTotal)}
              </span>
            </div>

            <div className="space-y-3">
              {paymentEntries.map((entry, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={entry.methodName}
                    onChange={(e) => {
                      const pm = paymentMethods.find((m) => m.name === e.target.value);
                      setPaymentEntries((prev) =>
                        prev.map((x, idx) =>
                          idx === i
                            ? { ...x, methodName: e.target.value, type: pm?.type || 'custom' }
                            : x
                        )
                      );
                    }}
                    className="col-span-5 px-2.5 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    {paymentMethods.map((pm) => (
                      <option key={pm.id} value={pm.name}>
                        {pm.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={entry.amount}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setPaymentEntries((prev) =>
                        prev.map((x, idx) => (idx === i ? { ...x, amount: val } : x))
                      );
                    }}
                    className="col-span-6 px-3 py-2 text-sm text-right font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  {paymentEntries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPaymentEntries((prev) => prev.filter((_, idx) => idx !== i))}
                      className="col-span-1 text-red-500 cursor-pointer"
                    >
                      <Icon name="delete" className="text-[18px]" />
                    </button>
                  )}
                </div>
              ))}

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    const pm = paymentMethods[1] || paymentMethods[0] || { name: 'QRIS', type: 'qris' };
                    const remaining = Math.max(0, grandTotal - paidSum);
                    setPaymentEntries((prev) => [
                      ...prev,
                      { methodName: pm.name, type: pm.type, amount: remaining },
                    ]);
                  }}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  + Tambah Split Pembayaran
                </button>
                <div className="flex gap-1.5">
                  {[grandTotal, 50000, 100000].map((quickAmt) => (
                    <button
                      key={quickAmt}
                      type="button"
                      onClick={() =>
                        setPaymentEntries((prev) =>
                          prev.map((x, idx) => (idx === 0 ? { ...x, amount: quickAmt } : x))
                        )
                      }
                      className="px-2 py-1 text-[11px] font-mono-num border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {quickAmt === grandTotal ? 'Uang Pas' : formatRupiah(quickAmt)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {paidSum < grandTotal && (
              <div className="p-3 border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 rounded-md space-y-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={allowCreditSale}
                    onChange={(e) => setAllowCreditSale(e.target.checked)}
                  />
                  <span>Catat sisa {formatRupiah(grandTotal - paidSum)} sebagai Piutang Pelanggan</span>
                </label>
                {allowCreditSale && (
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                )}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm">
              <span className="text-slate-500">Kembalian</span>
              <span className="font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
                {formatRupiah(changePreview)}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || (paidSum < grandTotal && !allowCreditSale)}
                className="px-5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Memproses...' : 'Selesaikan Pembayaran'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Held Transactions Modal */}
      {showHoldsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">Transaksi Tertunda</h3>
              <button type="button" onClick={() => setShowHoldsModal(false)} className="cursor-pointer">
                <Icon name="close" />
              </button>
            </div>
            {holds.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">Tidak ada transaksi tertunda.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {holds.map((h) => (
                  <div key={h.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium">{h.label}</div>
                      {h.notes && <div className="text-slate-500">{h.notes}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleResumeHold(h)}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded-md font-medium cursor-pointer"
                    >
                      Lanjutkan
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Customer Modal */}
      {showCustomerModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">Pilih Pelanggan</h3>
              <button type="button" onClick={() => setShowCustomerModal(false)} className="cursor-pointer">
                <Icon name="close" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomerId('');
                  setShowCustomerModal(false);
                }}
                className="w-full text-left py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 px-2 rounded cursor-pointer"
              >
                Pelanggan Umum (Walk-in)
              </button>
              {customers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCustomerId(c.id);
                    setShowCustomerModal(false);
                  }}
                  className="w-full text-left py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 px-2 rounded cursor-pointer flex justify-between"
                >
                  <span>{c.name}</span>
                  <span className="text-slate-500">{c.phone || c.customerGroup}</span>
                </button>
              ))}
            </div>
          </div>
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
