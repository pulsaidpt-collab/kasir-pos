import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatDateTimeId, formatRupiah, todayIsoJakarta } from '../shared/format.ts';
import { Icon } from '../components/Icon.tsx';

export type VerticalModuleKey =
  | 'restaurant'
  | 'booking'
  | 'laundry'
  | 'workshop'
  | 'rental'
  | 'gaming'
  | 'hotel';

interface IndustryModulePageProps {
  business: BusinessSummary;
  activeBranchId: string;
  moduleKey: VerticalModuleKey;
}

const MODULE_HEADERS: Record<VerticalModuleKey, { title: string; subtitle: string; icon: string }> = {
  restaurant: {
    title: 'Restoran & Kafe (KDS)',
    subtitle: 'Kelola meja makan, pesanan dapur/bar, modifier menu, dan alur sajian.',
    icon: 'restaurant',
  },
  booking: {
    title: 'Antrian & Booking Jasa',
    subtitle: 'Jadwal booking layanan, antrian pelanggan walk-in, dan status pengerjaan.',
    icon: 'event_available',
  },
  laundry: {
    title: 'Operasional Laundry',
    subtitle: 'Order cucian kiloan/satuan, layanan kilat, pelacakan tahap cuci, dan pembayaran.',
    icon: 'local_laundry_service',
  },
  workshop: {
    title: 'Servis Bengkel',
    subtitle: 'Catat kendaraan, plat nomor, mekanik, rincian jasa/suku cadang, dan garansi servis.',
    icon: 'build',
  },
  rental: {
    title: 'Rental & Sewa',
    subtitle: 'Ketersediaan unit, kontrak sewa, uang jaminan (deposit), dan check-in denda.',
    icon: 'key',
  },
  gaming: {
    title: 'Game Center & Billing Konsol',
    subtitle: 'Timer konsol tersinkronisasi server, jeda/lanjut, tambahan snack, dan billing otomatis.',
    icon: 'sports_esports',
  },
  hotel: {
    title: 'Hotel & Penginapan',
    subtitle: 'Status kebersihan kamar, reservasi tamu, check-in, dan check-out dengan biaya tambahan.',
    icon: 'hotel',
  },
};

function formatDurationClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export const IndustryModulePage: React.FC<IndustryModulePageProps> = ({
  business,
  activeBranchId,
  moduleKey,
}) => {
  const { apiFetch } = useAuth();
  const branchId = activeBranchId === 'all' ? business.branches[0]?.id || '' : activeBranchId;
  const [data, setData] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Synced server clock for gaming timers
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/businesses/${business.id}/modules/${moduleKey}/data`);
      setData(res || {});
      if (typeof res?.serverTimeMs === 'number') {
        setServerOffsetMs(res.serverTimeMs - Date.now());
        setNowMs(res.serverTimeMs);
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat data modul.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, business.id, moduleKey]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (moduleKey !== 'gaming') return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [moduleKey, serverOffsetMs]);

  const headerMeta = MODULE_HEADERS[moduleKey];

  const runMutation = async (fn: () => Promise<void>, successMessage?: string) => {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (successMessage) setNotice(successMessage);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Operasi gagal diproses.');
    } finally {
      setSubmitting(false);
    }
  };

  // ========================
  // 1. RESTAURANT / KDS STATE
  // ========================
  const [tableNo, setTableNo] = useState('');
  const [tableCap, setTableCap] = useState(4);
  const [tableArea, setTableArea] = useState('Utama');
  const [kdsTableId, setKdsTableId] = useState('');
  const [kdsOrderType, setKdsOrderType] = useState<'dine_in' | 'takeaway' | 'delivery'>('dine_in');
  const [kdsCustName, setKdsCustName] = useState('');
  const [kdsItemName, setKdsItemName] = useState('');
  const [kdsItemQty, setKdsItemQty] = useState(1);
  const [kdsItemPrice, setKdsItemPrice] = useState(25000);
  const [kdsItemMod, setKdsItemMod] = useState('');
  const [kdsItems, setKdsItems] = useState<Array<{ name: string; qty: number; price: number; modifiers?: string }>>([]);
  const [kdsNotes, setKdsNotes] = useState('');

  // ========================
  // 2. BOOKING STATE
  // ========================
  const [bkCust, setBkCust] = useState('');
  const [bkService, setBkService] = useState('');
  const [bkDuration, setBkDuration] = useState(45);
  const [bkPrice, setBkPrice] = useState(50000);
  const [bkSchedule, setBkSchedule] = useState(() => `${todayIsoJakarta()} 10:00`);
  const [bkNotes, setBkNotes] = useState('');

  // ========================
  // 3. LAUNDRY STATE
  // ========================
  const [ldCust, setLdCust] = useState('');
  const [ldPhone, setLdPhone] = useState('');
  const [ldService, setLdService] = useState('Cuci Komplit Kiloan');
  const [ldExpress, setLdExpress] = useState(false);
  const [ldWeight, setLdWeight] = useState('3');
  const [ldItemsCount, setLdItemsCount] = useState(0);
  const [ldTotal, setLdTotal] = useState(24000);
  const [ldEst, setLdEst] = useState('Besok 17:00');
  const [ldNotes, setLdNotes] = useState('');

  // ========================
  // 4. WORKSHOP STATE
  // ========================
  const [wsPlate, setWsPlate] = useState('');
  const [wsBrand, setWsBrand] = useState('');
  const [wsModel, setWsModel] = useState('');
  const [wsCust, setWsCust] = useState('');
  const [wsMech, setWsMech] = useState('');
  const [wsLabor, setWsLabor] = useState(50000);
  const [wsParts, setWsParts] = useState(0);
  const [wsWarranty, setWsWarranty] = useState(7);
  const [wsNotes, setWsNotes] = useState('');

  // ========================
  // 5. RENTAL STATE
  // ========================
  const [rtCode, setRtCode] = useState('');
  const [rtName, setRtName] = useState('');
  const [rtCat, setRtCat] = useState('Umum');
  const [rtRate, setRtRate] = useState(150000);
  const [rtDep, setRtDep] = useState(200000);

  const [rcItemId, setRcItemId] = useState('');
  const [rcCust, setRcCust] = useState('');
  const [rcPhone, setRcPhone] = useState('');
  const [rcStart, setRcStart] = useState(() => todayIsoJakarta());
  const [rcDue, setRcDue] = useState(() => todayIsoJakarta());
  const [rcDep, setRcDep] = useState(200000);
  const [rcFee, setRcFee] = useState(150000);
  const [checkinModal, setCheckinModal] = useState<any | null>(null);
  const [checkinLate, setCheckinLate] = useState(0);
  const [checkinDamage, setCheckinDamage] = useState(0);

  // ========================
  // 6. GAMING STATE
  // ========================
  const [gmName, setGmName] = useState('');
  const [gmType, setGmType] = useState('PS5');
  const [gmRoom, setGmRoom] = useState('Reguler');
  const [gmRate, setGmRate] = useState(20000);
  const [startModalConsole, setStartModalConsole] = useState<any | null>(null);
  const [gmPlayerName, setGmPlayerName] = useState('');
  const [gmPkgMinutes, setGmPkgMinutes] = useState('');
  const [snackModalSession, setSnackModalSession] = useState<any | null>(null);
  const [gmSnackAmount, setGmSnackAmount] = useState(15000);

  // ========================
  // 7. HOTEL STATE
  // ========================
  const [htRoomNo, setHtRoomNo] = useState('');
  const [htRoomType, setHtRoomType] = useState('Standard');
  const [htRate, setHtRate] = useState(350000);
  const [htSelectedRoomId, setHtSelectedRoomId] = useState('');
  const [htGuestName, setHtGuestName] = useState('');
  const [htGuestPhone, setHtGuestPhone] = useState('');
  const [htCheckIn, setHtCheckIn] = useState(() => todayIsoJakarta());
  const [htCheckOut, setHtCheckOut] = useState(() => todayIsoJakarta());
  const [htNights, setHtNights] = useState(1);
  const [htDeposit, setHtDeposit] = useState(100000);
  const [hotelCheckoutTarget, setHotelCheckoutTarget] = useState<any | null>(null);
  const [hotelExtraCharge, setHotelExtraCharge] = useState(0);

  const activeSessionByConsole = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of data.sessions || []) {
      if (s.status === 'active' || s.status === 'paused') {
        map.set(s.consoleId, s);
      }
    }
    return map;
  }, [data.sessions]);

  if (loading && !data) {
    return (
      <div className="h-48 animate-pulse bg-slate-200 dark:bg-slate-800 rounded-lg max-w-7xl" />
    );
  }

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Icon name={headerMeta.icon} className="text-2xl text-blue-600 dark:text-blue-400" />
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {headerMeta.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{headerMeta.subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Icon name="refresh" className="text-[16px]" />
          <span>Muat Ulang</span>
        </button>
      </div>

      {error && (
        <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-md">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-md">
          {notice}
        </div>
      )}

      {/* ================= RESTAURANT & KDS ================= */}
      {moduleKey === 'restaurant' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Tables Management */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold">Denah Meja</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!tableNo.trim()) return;
                  runMutation(async () => {
                    await apiFetch(`/api/businesses/${business.id}/modules/restaurant/tables`, {
                      method: 'POST',
                      body: JSON.stringify({
                        branchId,
                        tableNumber: tableNo.trim(),
                        capacity: Number(tableCap) || 4,
                        area: tableArea.trim() || 'Utama',
                      }),
                    });
                    setTableNo('');
                  }, 'Meja baru ditambahkan.');
                }}
                className="grid grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  required
                  value={tableNo}
                  onChange={(e) => setTableNo(e.target.value)}
                  placeholder="No. Meja (M-01)"
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="number"
                  min={1}
                  value={tableCap}
                  onChange={(e) => setTableCap(Number(e.target.value))}
                  placeholder="Kursi"
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
                >
                  + Meja
                </button>
              </form>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(data.tables || []).length === 0 ? (
                  <p className="col-span-3 text-xs text-slate-500 py-4 text-center">Belum ada meja terdaftar.</p>
                ) : (
                  (data.tables || []).map((tb: any) => (
                    <div
                      key={tb.id}
                      className={`p-3 rounded-md border text-xs ${
                        tb.status === 'occupied'
                          ? 'border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/20'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">{tb.tableNumber}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {tb.capacity} kursi · {tb.area}
                      </div>
                      <div
                        className={`text-[11px] font-medium mt-1 ${
                          tb.status === 'occupied'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {tb.status === 'occupied' ? 'Terisi' : 'Tersedia'}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* New Kitchen Order */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold">Kirim Pesanan Baru ke Dapur / Bar</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={kdsOrderType}
                  onChange={(e) => setKdsOrderType(e.target.value as any)}
                  className="px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="dine_in">Makan di Tempat (Dine-In)</option>
                  <option value="takeaway">Bawa Pulang (Takeaway)</option>
                  <option value="delivery">Pesan Antar (Delivery)</option>
                </select>
                <select
                  value={kdsTableId}
                  onChange={(e) => setKdsTableId(e.target.value)}
                  className="px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="">-- Pilih Meja (Opsional) --</option>
                  {(data.tables || []).map((tb: any) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.tableNumber} ({tb.status === 'occupied' ? 'Terisi' : 'Tersedia'})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={kdsCustName}
                  onChange={(e) => setKdsCustName(e.target.value)}
                  placeholder="Nama Tamu"
                  className="px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={kdsItemName}
                  onChange={(e) => setKdsItemName(e.target.value)}
                  placeholder="Nama Menu (contoh: Kopi Susu Aren)"
                  className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="number"
                  min={1}
                  value={kdsItemQty}
                  onChange={(e) => setKdsItemQty(Number(e.target.value))}
                  placeholder="Qty"
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="number"
                  min={0}
                  value={kdsItemPrice}
                  onChange={(e) => setKdsItemPrice(Number(e.target.value))}
                  placeholder="Harga"
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  value={kdsItemMod}
                  onChange={(e) => setKdsItemMod(e.target.value)}
                  placeholder="Catatan/Modifier"
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!kdsItemName.trim()) return;
                    setKdsItems((prev) => [
                      ...prev,
                      {
                        name: kdsItemName.trim(),
                        qty: Math.max(1, kdsItemQty),
                        price: Math.max(0, kdsItemPrice),
                        modifiers: kdsItemMod.trim() || undefined,
                      },
                    ]);
                    setKdsItemName('');
                    setKdsItemMod('');
                  }}
                  className="sm:col-span-1 px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-white dark:text-slate-900 rounded-md cursor-pointer"
                >
                  +
                </button>
              </div>

              {kdsItems.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-md divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {kdsItems.map((it, idx) => (
                    <div key={idx} className="px-3 py-2 flex items-center justify-between">
                      <div>
                        <span className="font-medium">{it.qty}x {it.name}</span>
                        {it.modifiers && <span className="text-slate-500 ml-2">({it.modifiers})</span>}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num">{formatRupiah(it.qty * it.price)}</span>
                        <button
                          type="button"
                          onClick={() => setKdsItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-500 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={kdsNotes}
                  onChange={(e) => setKdsNotes(e.target.value)}
                  placeholder="Catatan umum pesanan..."
                  className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <button
                  type="button"
                  disabled={submitting || kdsItems.length === 0}
                  onClick={() =>
                    runMutation(async () => {
                      await apiFetch(`/api/businesses/${business.id}/modules/restaurant/orders`, {
                        method: 'POST',
                        body: JSON.stringify({
                          branchId,
                          tableId: kdsTableId || null,
                          orderType: kdsOrderType,
                          customerName: kdsCustName.trim() || 'Tamu',
                          items: kdsItems,
                          notes: kdsNotes.trim() || undefined,
                        }),
                      });
                      setKdsItems([]);
                      setKdsCustName('');
                      setKdsNotes('');
                    }, 'Pesanan berhasil dikirim ke layar dapur.')
                  }
                  className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer disabled:opacity-50"
                >
                  Kirim ke Dapur
                </button>
              </div>
            </div>
          </div>

          {/* Kitchen Display System Board */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">Antrian Layar Dapur (Kitchen Display)</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-5">
              {(data.orders || []).length === 0 ? (
                <p className="col-span-3 text-xs text-slate-500 text-center py-6">Belum ada pesanan dapur.</p>
              ) : (
                (data.orders || []).map((ord: any) => {
                  const tableObj = (data.tables || []).find((t: any) => t.id === ord.tableId);
                  return (
                    <div
                      key={ord.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-mono-num font-semibold text-xs">{ord.orderNumber}</span>
                          <span className="text-xs font-medium text-blue-600 dark:text-blue-400 capitalize">
                            {ord.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          {ord.customerName} · {tableObj ? `Meja ${tableObj.tableNumber}` : ord.orderType}
                        </div>
                        <ul className="mt-3 space-y-1 text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
                          {(ord.items || []).map((it: any, idx: number) => (
                            <li key={idx} className="flex justify-between">
                              <span>
                                {it.qty}x {it.name}
                                {it.modifiers ? ` (${it.modifiers})` : ''}
                              </span>
                              <span className="font-mono-num text-slate-500">
                                {formatRupiah(it.qty * it.price)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-xs font-mono-num font-semibold">{formatRupiah(ord.totalAmount)}</span>
                        <div className="flex gap-1.5">
                          {ord.status === 'baru' && (
                            <button
                              type="button"
                              onClick={() =>
                                runMutation(() =>
                                  apiFetch(`/api/businesses/${business.id}/modules/restaurant/orders/${ord.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: 'diproses' }),
                                  })
                                )
                              }
                              className="px-2.5 py-1 text-[11px] bg-amber-600 text-white rounded cursor-pointer"
                            >
                              Masak
                            </button>
                          )}
                          {ord.status === 'diproses' && (
                            <button
                              type="button"
                              onClick={() =>
                                runMutation(() =>
                                  apiFetch(`/api/businesses/${business.id}/modules/restaurant/orders/${ord.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: 'siap' }),
                                  })
                                )
                              }
                              className="px-2.5 py-1 text-[11px] bg-blue-600 text-white rounded cursor-pointer"
                            >
                              Siap Saji
                            </button>
                          )}
                          {(ord.status === 'siap' || ord.status === 'disajikan') && (
                            <button
                              type="button"
                              onClick={() =>
                                runMutation(() =>
                                  apiFetch(`/api/businesses/${business.id}/modules/restaurant/orders/${ord.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: 'selesai' }),
                                  })
                                )
                              }
                              className="px-2.5 py-1 text-[11px] bg-emerald-600 text-white rounded cursor-pointer"
                            >
                              Selesai
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= BOOKING / BARBERSHOP / SALON ================= */}
      {moduleKey === 'booking' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runMutation(async () => {
                await apiFetch(`/api/businesses/${business.id}/modules/booking`, {
                  method: 'POST',
                  body: JSON.stringify({
                    branchId,
                    customerName: bkCust.trim(),
                    serviceName: bkService.trim(),
                    durationMinutes: Number(bkDuration) || 45,
                    price: Number(bkPrice) || 0,
                    scheduledAt: bkSchedule.trim(),
                    notes: bkNotes.trim() || undefined,
                  }),
                });
                setBkCust('');
                setBkService('');
                setBkNotes('');
              }, 'Booking layanan berhasil dicatat.');
            }}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-sm font-semibold">Tambah Jadwal / Antrian</h3>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nama Pelanggan *</label>
              <input
                type="text"
                required
                value={bkCust}
                onChange={(e) => setBkCust(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nama Layanan *</label>
              <input
                type="text"
                required
                value={bkService}
                onChange={(e) => setBkService(e.target.value)}
                placeholder="Potong Rambut + Cuci / Grooming"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Durasi (Menit)</label>
                <input
                  type="number"
                  min={5}
                  value={bkDuration}
                  onChange={(e) => setBkDuration(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Tarif (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={bkPrice}
                  onChange={(e) => setBkPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Jadwal *</label>
              <input
                type="text"
                required
                value={bkSchedule}
                onChange={(e) => setBkSchedule(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Catatan</label>
              <input
                type="text"
                value={bkNotes}
                onChange={(e) => setBkNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
            >
              Simpan Jadwal Booking
            </button>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">Daftar Antrian &amp; Booking</h3>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left font-medium px-4 py-2.5">Pelanggan</th>
                  <th className="text-left font-medium px-4 py-2.5">Layanan</th>
                  <th className="text-left font-medium px-4 py-2.5">Jadwal</th>
                  <th className="text-right font-medium px-4 py-2.5">Tarif</th>
                  <th className="text-right font-medium px-4 py-2.5">Status &amp; Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.bookings || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Belum ada jadwal booking.
                    </td>
                  </tr>
                ) : (
                  (data.bookings || []).map((b: any) => (
                    <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-medium">{b.customerName}</td>
                      <td className="px-4 py-2.5">
                        {b.serviceName} ({b.durationMinutes} mnt)
                      </td>
                      <td className="px-4 py-2.5 font-mono-num">{b.scheduledAt}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num">{formatRupiah(b.price)}</td>
                      <td className="px-4 py-2.5 text-right space-x-2">
                        <span className="capitalize font-medium text-slate-600 dark:text-slate-300">{b.status}</span>
                        {b.status === 'menunggu' && (
                          <button
                            type="button"
                            onClick={() =>
                              runMutation(() =>
                                apiFetch(`/api/businesses/${business.id}/modules/booking/${b.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'berlangsung' }),
                                })
                              )
                            }
                            className="px-2 py-1 bg-blue-600 text-white rounded cursor-pointer"
                          >
                            Mulai
                          </button>
                        )}
                        {b.status === 'berlangsung' && (
                          <button
                            type="button"
                            onClick={() =>
                              runMutation(() =>
                                apiFetch(`/api/businesses/${business.id}/modules/booking/${b.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'selesai' }),
                                })
                              )
                            }
                            className="px-2 py-1 bg-emerald-600 text-white rounded cursor-pointer"
                          >
                            Selesai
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

      {/* ================= LAUNDRY ================= */}
      {moduleKey === 'laundry' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runMutation(async () => {
                await apiFetch(`/api/businesses/${business.id}/modules/laundry`, {
                  method: 'POST',
                  body: JSON.stringify({
                    branchId,
                    customerName: ldCust.trim(),
                    customerPhone: ldPhone.trim(),
                    serviceType: ldService,
                    isExpress: ldExpress,
                    weightKg: ldWeight,
                    itemCount: Number(ldItemsCount) || 0,
                    totalAmount: Number(ldTotal) || 0,
                    estimatedDone: ldEst.trim(),
                    notes: ldNotes.trim(),
                  }),
                });
                setLdCust('');
                setLdPhone('');
                setLdNotes('');
              }, 'Order laundry berhasil dibuat.');
            }}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-sm font-semibold">Terima Order Laundry Baru</h3>
            <input
              type="text"
              required
              value={ldCust}
              onChange={(e) => setLdCust(e.target.value)}
              placeholder="Nama Pelanggan *"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={ldPhone}
              onChange={(e) => setLdPhone(e.target.value)}
              placeholder="No. WhatsApp / Telepon"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
            />
            <select
              value={ldService}
              onChange={(e) => setLdService(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              <option value="Cuci Komplit Kiloan">Cuci Komplit Kiloan</option>
              <option value="Cuci Kering Lipat">Cuci Kering Lipat</option>
              <option value="Setrika Saja">Setrika Saja</option>
              <option value="Satuan / Bedcover / Jas">Satuan / Bedcover / Jas</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Berat (Kg)</label>
                <input
                  type="text"
                  value={ldWeight}
                  onChange={(e) => setLdWeight(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Jumlah Potong</label>
                <input
                  type="number"
                  min={0}
                  value={ldItemsCount}
                  onChange={(e) => setLdItemsCount(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Total Biaya (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={ldTotal}
                  onChange={(e) => setLdTotal(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Estimasi Selesai</label>
                <input
                  type="text"
                  value={ldEst}
                  onChange={(e) => setLdEst(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={ldExpress}
                onChange={(e) => setLdExpress(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Layanan Ekspres (Kilat)</span>
            </label>
            <input
              type="text"
              value={ldNotes}
              onChange={(e) => setLdNotes(e.target.value)}
              placeholder="Catatan parfum / noda..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
            >
              Buat Order Laundry
            </button>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">Pelacakan Cucian</h3>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left font-medium px-4 py-2.5">Order</th>
                  <th className="text-left font-medium px-4 py-2.5">Pelanggan</th>
                  <th className="text-left font-medium px-4 py-2.5">Layanan</th>
                  <th className="text-right font-medium px-4 py-2.5">Total</th>
                  <th className="text-right font-medium px-4 py-2.5">Tahap &amp; Bayar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.orders || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Belum ada order laundry.
                    </td>
                  </tr>
                ) : (
                  (data.orders || []).map((ord: any) => {
                    const nextMap: Record<string, string> = {
                      diterima: 'dicuci',
                      dicuci: 'dikeringkan',
                      dikeringkan: 'disetrika',
                      disetrika: 'siap',
                      siap: 'selesai',
                    };
                    const nextStatus = nextMap[ord.status];
                    return (
                      <tr key={ord.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-mono-num font-medium">
                          {ord.orderNumber}
                          {ord.isExpress && <span className="ml-1 text-[10px] text-amber-600 font-sans">Kilat</span>}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{ord.customerName}</div>
                          <div className="text-[11px] text-slate-500">{ord.customerPhone}</div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div>{ord.serviceType}</div>
                          <div className="text-[11px] text-slate-500">{ord.weightKg} kg · Est: {ord.estimatedDone}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num">
                          <div className="font-semibold">{formatRupiah(ord.totalAmount)}</div>
                          <button
                            type="button"
                            onClick={() =>
                              runMutation(() =>
                                apiFetch(`/api/businesses/${business.id}/modules/laundry/${ord.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    paymentStatus: ord.paymentStatus === 'lunas' ? 'belum_lunas' : 'lunas',
                                  }),
                                })
                              )
                            }
                            className={`text-[11px] underline cursor-pointer ${
                              ord.paymentStatus === 'lunas' ? 'text-emerald-600' : 'text-red-600'
                            }`}
                          >
                            {ord.paymentStatus === 'lunas' ? 'Lunas' : 'Tandai Lunas'}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-2">
                          <span className="capitalize font-medium">{ord.status}</span>
                          {nextStatus && (
                            <button
                              type="button"
                              onClick={() =>
                                runMutation(() =>
                                  apiFetch(`/api/businesses/${business.id}/modules/laundry/${ord.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: nextStatus }),
                                  })
                                )
                              }
                              className="px-2 py-1 bg-blue-600 text-white rounded capitalize cursor-pointer"
                            >
                              Ke {nextStatus}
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
        </div>
      )}

      {/* ================= WORKSHOP / BENGKEL ================= */}
      {moduleKey === 'workshop' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runMutation(async () => {
                await apiFetch(`/api/businesses/${business.id}/modules/workshop`, {
                  method: 'POST',
                  body: JSON.stringify({
                    branchId,
                    plateNumber: wsPlate.trim().toUpperCase(),
                    vehicleBrand: wsBrand.trim(),
                    vehicleModel: wsModel.trim(),
                    customerName: wsCust.trim(),
                    mechanicName: wsMech.trim(),
                    laborFee: Number(wsLabor) || 0,
                    partsCost: Number(wsParts) || 0,
                    warrantyDays: Number(wsWarranty) || 7,
                    notes: wsNotes.trim(),
                  }),
                });
                setWsPlate('');
                setWsCust('');
                setWsNotes('');
              }, 'Order servis bengkel ditambahkan.');
            }}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-sm font-semibold">Catat Servis Kendaraan</h3>
            <input
              type="text"
              required
              value={wsPlate}
              onChange={(e) => setWsPlate(e.target.value)}
              placeholder="Nomor Polisi (B 1234 XYZ) *"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md uppercase font-mono-num"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={wsBrand}
                onChange={(e) => setWsBrand(e.target.value)}
                placeholder="Merek (Honda/Toyota)"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <input
                type="text"
                value={wsModel}
                onChange={(e) => setWsModel(e.target.value)}
                placeholder="Tipe/Model"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
            <input
              type="text"
              required
              value={wsCust}
              onChange={(e) => setWsCust(e.target.value)}
              placeholder="Nama Pemilik / Pelanggan *"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={wsMech}
              onChange={(e) => setWsMech(e.target.value)}
              placeholder="Nama Mekanik"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Biaya Jasa</label>
                <input
                  type="number"
                  min={0}
                  value={wsLabor}
                  onChange={(e) => setWsLabor(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Suku Cadang</label>
                <input
                  type="number"
                  min={0}
                  value={wsParts}
                  onChange={(e) => setWsParts(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Garansi (Hr)</label>
                <input
                  type="number"
                  min={0}
                  value={wsWarranty}
                  onChange={(e) => setWsWarranty(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
            </div>
            <input
              type="text"
              value={wsNotes}
              onChange={(e) => setWsNotes(e.target.value)}
              placeholder="Keluhan & tindakan servis..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
            >
              Buat Work Order Servis
            </button>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">Daftar Servis Bengkel</h3>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left font-medium px-4 py-2.5">Kendaraan &amp; No. Order</th>
                  <th className="text-left font-medium px-4 py-2.5">Pelanggan / Mekanik</th>
                  <th className="text-right font-medium px-4 py-2.5">Total Biaya</th>
                  <th className="text-right font-medium px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.orders || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      Belum ada order servis bengkel.
                    </td>
                  </tr>
                ) : (
                  (data.orders || []).map((ord: any) => {
                    const nextMap: Record<string, string> = {
                      antri: 'dikerjakan',
                      dikerjakan: 'selesai',
                      selesai: 'diambil',
                    };
                    const nextStatus = nextMap[ord.status];
                    return (
                      <tr key={ord.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5">
                          <div className="font-mono-num font-semibold">{ord.plateNumber} · {ord.orderNumber}</div>
                          <div className="text-[11px] text-slate-500">
                            {ord.vehicleBrand} {ord.vehicleModel} · Garansi {ord.warrantyDays} hari
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{ord.customerName}</div>
                          <div className="text-[11px] text-slate-500">Mekanik: {ord.mechanicName || '-'}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num">
                          <div className="font-semibold">{formatRupiah(ord.totalAmount)}</div>
                          <div className="text-[11px] text-slate-500">
                            Jasa {formatRupiah(ord.laborFee)} + Part {formatRupiah(ord.partsCost)}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-2">
                          <span className="capitalize font-medium">{ord.status}</span>
                          {nextStatus && (
                            <button
                              type="button"
                              onClick={() =>
                                runMutation(() =>
                                  apiFetch(`/api/businesses/${business.id}/modules/workshop/${ord.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ status: nextStatus }),
                                  })
                                )
                              }
                              className="px-2 py-1 bg-blue-600 text-white rounded capitalize cursor-pointer"
                            >
                              {nextStatus}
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
        </div>
      )}

      {/* ================= RENTAL ================= */}
      {moduleKey === 'rental' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runMutation(async () => {
                  await apiFetch(`/api/businesses/${business.id}/modules/rental/items`, {
                    method: 'POST',
                    body: JSON.stringify({
                      branchId,
                      code: rtCode.trim().toUpperCase(),
                      name: rtName.trim(),
                      category: rtCat.trim() || 'Umum',
                      dailyRate: Number(rtRate) || 0,
                      depositAmount: Number(rtDep) || 0,
                    }),
                  });
                  setRtCode('');
                  setRtName('');
                }, 'Unit sewa baru ditambahkan.');
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold">Tambah Unit Rental</h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={rtCode}
                  onChange={(e) => setRtCode(e.target.value)}
                  placeholder="Kode Unit *"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  required
                  value={rtName}
                  onChange={(e) => setRtName(e.target.value)}
                  placeholder="Nama Unit (Kamera/Mobil) *"
                  className="col-span-2 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={rtCat}
                  onChange={(e) => setRtCat(e.target.value)}
                  placeholder="Kategori"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="number"
                  min={0}
                  value={rtRate}
                  onChange={(e) => setRtRate(Number(e.target.value))}
                  placeholder="Tarif/Hari"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={rtDep}
                  onChange={(e) => setRtDep(Number(e.target.value))}
                  placeholder="Deposit"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-md cursor-pointer"
              >
                Simpan Unit
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rcItemId) return;
                runMutation(async () => {
                  await apiFetch(`/api/businesses/${business.id}/modules/rental/contracts`, {
                    method: 'POST',
                    body: JSON.stringify({
                      rentalItemId: rcItemId,
                      customerName: rcCust.trim(),
                      customerPhone: rcPhone.trim(),
                      startDate: rcStart,
                      dueDate: rcDue,
                      depositPaid: Number(rcDep) || 0,
                      rentalFee: Number(rcFee) || 0,
                    }),
                  });
                  setRcCust('');
                  setRcPhone('');
                  setRcItemId('');
                }, 'Kontrak sewa berhasil dibuat.');
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold">Buat Kontrak Sewa Baru</h3>
              <select
                required
                value={rcItemId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRcItemId(id);
                  const unit = (data.items || []).find((i: any) => i.id === id);
                  if (unit) {
                    setRcFee(unit.dailyRate);
                    setRcDep(unit.depositAmount);
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                <option value="">-- Pilih Unit Tersedia --</option>
                {(data.items || [])
                  .filter((i: any) => i.status === 'tersedia')
                  .map((i: any) => (
                    <option key={i.id} value={i.id}>
                      [{i.code}] {i.name} · {formatRupiah(i.dailyRate)}/hari
                    </option>
                  ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={rcCust}
                  onChange={(e) => setRcCust(e.target.value)}
                  placeholder="Nama Penyewa *"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  value={rcPhone}
                  onChange={(e) => setRcPhone(e.target.value)}
                  placeholder="No. Telepon"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                <input
                  type="date"
                  value={rcStart}
                  onChange={(e) => setRcStart(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
                <input
                  type="date"
                  value={rcDue}
                  onChange={(e) => setRcDue(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={rcFee}
                  onChange={(e) => setRcFee(Number(e.target.value))}
                  placeholder="Biaya Sewa"
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={rcDep}
                  onChange={(e) => setRcDep(Number(e.target.value))}
                  placeholder="Deposit"
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
              >
                Serahkan Unit &amp; Aktifkan Sewa
              </button>
            </form>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">Kontrak Sewa Aktif &amp; Riwayat</h3>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left font-medium px-4 py-2.5">Unit</th>
                  <th className="text-left font-medium px-4 py-2.5">Penyewa</th>
                  <th className="text-left font-medium px-4 py-2.5">Periode</th>
                  <th className="text-right font-medium px-4 py-2.5">Sewa &amp; Deposit</th>
                  <th className="text-right font-medium px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.contracts || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Belum ada kontrak sewa.
                    </td>
                  </tr>
                ) : (
                  (data.contracts || []).map((c: any) => {
                    const item = (data.items || []).find((i: any) => i.id === c.rentalItemId);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-medium">{item ? `[${item.code}] ${item.name}` : c.rentalItemId}</td>
                        <td className="px-4 py-2.5">
                          <div>{c.customerName}</div>
                          <div className="text-[11px] text-slate-500">{c.customerPhone}</div>
                        </td>
                        <td className="px-4 py-2.5 font-mono-num">
                          {c.startDate} s/d {c.dueDate}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num">
                          <div>Sewa: {formatRupiah(c.rentalFee)}</div>
                          <div className="text-[11px] text-slate-500">Deposit: {formatRupiah(c.depositPaid)}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {c.status === 'aktif' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCheckinModal(c);
                                setCheckinLate(0);
                                setCheckinDamage(0);
                              }}
                              className="px-2.5 py-1 bg-emerald-600 text-white rounded cursor-pointer"
                            >
                              Check-In Pengembalian
                            </button>
                          ) : (
                            <span className="text-slate-500">
                              Selesai {c.lateFee + c.damageFee > 0 ? `(Denda ${formatRupiah(c.lateFee + c.damageFee)})` : ''}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= GAMING / PLAYSTATION CENTER ================= */}
      {moduleKey === 'gaming' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runMutation(async () => {
                await apiFetch(`/api/businesses/${business.id}/modules/gaming/consoles`, {
                  method: 'POST',
                  body: JSON.stringify({
                    branchId,
                    consoleName: gmName.trim(),
                    consoleType: gmType,
                    roomName: gmRoom.trim() || 'Reguler',
                    hourlyRate: Number(gmRate) || 20000,
                  }),
                });
                setGmName('');
              }, 'Konsol baru berhasil ditambahkan.');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Nama Unit Konsol *</label>
              <input
                type="text"
                required
                value={gmName}
                onChange={(e) => setGmName(e.target.value)}
                placeholder="PS5 - Booth 01"
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Tipe Konsol</label>
              <select
                value={gmType}
                onChange={(e) => setGmType(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                <option value="PS5">PlayStation 5</option>
                <option value="PS4 Pro">PlayStation 4 Pro</option>
                <option value="Nintendo Switch">Nintendo Switch</option>
                <option value="PC Gaming">PC Gaming</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Ruangan</label>
              <input
                type="text"
                value={gmRoom}
                onChange={(e) => setGmRoom(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Tarif per Jam (Rp)</label>
              <input
                type="number"
                min={1000}
                value={gmRate}
                onChange={(e) => setGmRate(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="py-2 px-4 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
            >
              + Tambah Konsol
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(data.consoles || []).length === 0 ? (
              <div className="col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-xs text-slate-500">
                Belum ada konsol terdaftar. Tambahkan unit konsol PS4/PS5 di atas untuk mulai billing real-time.
              </div>
            ) : (
              (data.consoles || []).map((cons: any) => {
                const sess = activeSessionByConsole.get(cons.id);
                let elapsedSec = 0;
                let estimatedBill = 0;
                if (sess) {
                  const startedMs = new Date(sess.startedAt).getTime();
                  const endRefMs = sess.pausedAt ? new Date(sess.pausedAt).getTime() : nowMs;
                  elapsedSec = Math.max(0, Math.floor((endRefMs - startedMs) / 1000) - (sess.accumulatedPausedSeconds || 0));
                  const billableMin = Math.max(15, Math.ceil(elapsedSec / 60));
                  estimatedBill = Math.round((billableMin / 60) * sess.hourlyRate) + (sess.snackTotal || 0);
                }

                return (
                  <div
                    key={cons.id}
                    className={`bg-white dark:bg-slate-900 border rounded-lg p-5 space-y-4 ${
                      sess?.status === 'active'
                        ? 'border-blue-500 dark:border-blue-500'
                        : sess?.status === 'paused'
                        ? 'border-amber-500 dark:border-amber-600'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                          {cons.consoleName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {cons.consoleType} · {cons.roomName} · {formatRupiah(cons.hourlyRate)}/jam
                        </div>
                      </div>
                      <span
                        className={`text-xs font-medium capitalize ${
                          cons.status === 'aktif'
                            ? 'text-blue-600 dark:text-blue-400'
                            : cons.status === 'jeda'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {cons.status}
                      </span>
                    </div>

                    {sess ? (
                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-500">Pemain: {sess.customerName}</span>
                          {sess.packageMinutes && (
                            <span className="text-[11px] font-mono-num text-blue-600 dark:text-blue-400">
                              Paket {sess.packageMinutes} mnt
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between">
                          <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
                            {formatDurationClock(elapsedSec)}
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] text-slate-500">Estimasi Tagihan</div>
                            <div className="text-base font-bold font-mono-num text-blue-600 dark:text-blue-400">
                              {formatRupiah(estimatedBill)}
                            </div>
                          </div>
                        </div>
                        {sess.snackTotal > 0 && (
                          <div className="text-[11px] text-slate-500 font-mono-num">
                            Termasuk snack/minuman: {formatRupiah(sess.snackTotal)}
                          </div>
                        )}
                        <div className="grid grid-cols-3 gap-2">
                          {sess.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() =>
                                runMutation(() =>
                                  apiFetch(`/api/businesses/${business.id}/modules/gaming/sessions/${sess.id}/action`, {
                                    method: 'POST',
                                    body: JSON.stringify({ action: 'pause' }),
                                  })
                                )
                              }
                              className="py-1.5 text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded cursor-pointer"
                            >
                              Jeda
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                runMutation(() =>
                                  apiFetch(`/api/businesses/${business.id}/modules/gaming/sessions/${sess.id}/action`, {
                                    method: 'POST',
                                    body: JSON.stringify({ action: 'resume' }),
                                  })
                                )
                              }
                              className="py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded cursor-pointer"
                            >
                              Lanjut
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSnackModalSession(sess);
                              setGmSnackAmount(15000);
                            }}
                            className="py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            + Snack
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runMutation(
                                () =>
                                  apiFetch(`/api/businesses/${business.id}/modules/gaming/sessions/${sess.id}/action`, {
                                    method: 'POST',
                                    body: JSON.stringify({ action: 'stop' }),
                                  }),
                                'Sesi permainan selesai dan tagihan difinalisasi.'
                              )
                            }
                            className="py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded cursor-pointer"
                          >
                            Stop &amp; Hitung
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setStartModalConsole(cons);
                          setGmPlayerName('');
                          setGmPkgMinutes('');
                        }}
                        className="w-full py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
                      >
                        Mulai Sesi Bermain
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">Riwayat Sesi Billing Konsol</h3>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left font-medium px-4 py-2.5">Konsol</th>
                  <th className="text-left font-medium px-4 py-2.5">Pemain</th>
                  <th className="text-left font-medium px-4 py-2.5">Mulai / Selesai</th>
                  <th className="text-right font-medium px-4 py-2.5">Snack</th>
                  <th className="text-right font-medium px-4 py-2.5">Tagihan Final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.sessions || []).filter((s: any) => s.status === 'completed').length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      Belum ada riwayat sesi yang selesai.
                    </td>
                  </tr>
                ) : (
                  (data.sessions || [])
                    .filter((s: any) => s.status === 'completed')
                    .map((s: any) => {
                      const cons = (data.consoles || []).find((c: any) => c.id === s.consoleId);
                      return (
                        <tr key={s.id}>
                          <td className="px-4 py-2.5 font-medium">{cons?.consoleName || s.consoleId}</td>
                          <td className="px-4 py-2.5">{s.customerName}</td>
                          <td className="px-4 py-2.5 font-mono-num text-slate-500">
                            {formatDateTimeId(s.startedAt)} - {s.endedAt ? formatDateTimeId(s.endedAt) : '-'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num">{formatRupiah(s.snackTotal)}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num font-semibold">
                            {formatRupiah(s.totalBill)}
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= HOTEL & PENGINAPAN ================= */}
      {moduleKey === 'hotel' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runMutation(async () => {
                  await apiFetch(`/api/businesses/${business.id}/modules/hotel/rooms`, {
                    method: 'POST',
                    body: JSON.stringify({
                      branchId,
                      roomNumber: htRoomNo.trim(),
                      roomType: htRoomType,
                      nightlyRate: Number(htRate) || 300000,
                    }),
                  });
                  setHtRoomNo('');
                }, 'Kamar baru ditambahkan.');
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold">Tambah Kamar Penginapan</h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={htRoomNo}
                  onChange={(e) => setHtRoomNo(e.target.value)}
                  placeholder="No. Kamar (101) *"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <select
                  value={htRoomType}
                  onChange={(e) => setHtRoomType(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="Standard">Standard</option>
                  <option value="Deluxe">Deluxe</option>
                  <option value="Suite">Suite</option>
                  <option value="Family">Family</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={htRate}
                  onChange={(e) => setHtRate(Number(e.target.value))}
                  placeholder="Tarif/Malam"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-md cursor-pointer"
              >
                Simpan Kamar
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!htSelectedRoomId) return;
                runMutation(async () => {
                  await apiFetch(`/api/businesses/${business.id}/modules/hotel/bookings`, {
                    method: 'POST',
                    body: JSON.stringify({
                      roomId: htSelectedRoomId,
                      guestName: htGuestName.trim(),
                      guestPhone: htGuestPhone.trim(),
                      checkInDate: htCheckIn,
                      checkOutDate: htCheckOut,
                      nights: Number(htNights) || 1,
                      deposit: Number(htDeposit) || 0,
                    }),
                  });
                  setHtGuestName('');
                  setHtGuestPhone('');
                  setHtSelectedRoomId('');
                }, 'Check-in tamu berhasil dicatat.');
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold">Check-In Tamu Baru</h3>
              <select
                required
                value={htSelectedRoomId}
                onChange={(e) => setHtSelectedRoomId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                <option value="">-- Pilih Kamar Tersedia --</option>
                {(data.rooms || [])
                  .filter((r: any) => r.status === 'tersedia')
                  .map((r: any) => (
                    <option key={r.id} value={r.id}>
                      Kamar {r.roomNumber} ({r.roomType}) · {formatRupiah(r.nightlyRate)}/mlm
                    </option>
                  ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={htGuestName}
                  onChange={(e) => setHtGuestName(e.target.value)}
                  placeholder="Nama Tamu *"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  value={htGuestPhone}
                  onChange={(e) => setHtGuestPhone(e.target.value)}
                  placeholder="No. Telepon"
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                <input
                  type="date"
                  value={htCheckIn}
                  onChange={(e) => setHtCheckIn(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
                <input
                  type="date"
                  value={htCheckOut}
                  onChange={(e) => setHtCheckOut(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
                <input
                  type="number"
                  min={1}
                  value={htNights}
                  onChange={(e) => setHtNights(Number(e.target.value))}
                  placeholder="Malam"
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={htDeposit}
                  onChange={(e) => setHtDeposit(Number(e.target.value))}
                  placeholder="Deposit"
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
              >
                Proses Check-In
              </button>
            </form>
          </div>

          {/* Room Status Board */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {(data.rooms || []).map((room: any) => (
              <div
                key={room.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm">{room.roomNumber}</span>
                  <span
                    className={`capitalize font-medium ${
                      room.status === 'tersedia'
                        ? 'text-emerald-600'
                        : room.status === 'terisi'
                        ? 'text-blue-600'
                        : 'text-amber-600'
                    }`}
                  >
                    {room.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {room.roomType} · {formatRupiah(room.nightlyRate)}
                </div>
                {room.status === 'dibersihkan' && (
                  <button
                    type="button"
                    onClick={() =>
                      runMutation(() =>
                        apiFetch(`/api/businesses/${business.id}/modules/hotel/rooms/${room.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'tersedia' }),
                        })
                      )
                    }
                    className="w-full py-1 text-[11px] bg-emerald-600 text-white rounded cursor-pointer"
                  >
                    Siap Huni
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">Daftar Tamu Menginap &amp; Riwayat</h3>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left font-medium px-4 py-2.5">Kamar</th>
                  <th className="text-left font-medium px-4 py-2.5">Tamu</th>
                  <th className="text-left font-medium px-4 py-2.5">Check-In / Out</th>
                  <th className="text-right font-medium px-4 py-2.5">Total Tagihan</th>
                  <th className="text-right font-medium px-4 py-2.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.bookings || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      Belum ada tamu terdaftar.
                    </td>
                  </tr>
                ) : (
                  (data.bookings || []).map((bk: any) => {
                    const room = (data.rooms || []).find((r: any) => r.id === bk.roomId);
                    return (
                      <tr key={bk.id}>
                        <td className="px-4 py-2.5 font-medium">Kamar {room?.roomNumber || '-'}</td>
                        <td className="px-4 py-2.5">
                          <div>{bk.guestName}</div>
                          <div className="text-[11px] text-slate-500">{bk.guestPhone}</div>
                        </td>
                        <td className="px-4 py-2.5 font-mono-num">
                          {bk.checkInDate} → {bk.checkOutDate} ({bk.nights} mlm)
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num font-semibold">
                          {formatRupiah(bk.totalAmount)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {bk.status === 'check_in' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setHotelCheckoutTarget(bk);
                                setHotelExtraCharge(0);
                              }}
                              className="px-2.5 py-1 bg-blue-600 text-white rounded cursor-pointer"
                            >
                              Check-Out
                            </button>
                          ) : (
                            <span className="text-slate-500">Sudah Check-Out</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= MODALS ================= */}
      {startModalConsole && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold">
              Mulai Sesi · {startModalConsole.consoleName}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Nama Pemain</label>
                <input
                  type="text"
                  value={gmPlayerName}
                  onChange={(e) => setGmPlayerName(e.target.value)}
                  placeholder="Pemain"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Paket Waktu (Menit, kosongkan untuk Open Timer)</label>
                <input
                  type="number"
                  min={15}
                  value={gmPkgMinutes}
                  onChange={(e) => setGmPkgMinutes(e.target.value)}
                  placeholder="Contoh: 60, 120, atau kosong"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStartModalConsole(null)}
                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const cons = startModalConsole;
                  setStartModalConsole(null);
                  runMutation(() =>
                    apiFetch(`/api/businesses/${business.id}/modules/gaming/sessions/start`, {
                      method: 'POST',
                      body: JSON.stringify({
                        consoleId: cons.id,
                        customerName: gmPlayerName.trim() || 'Pemain',
                        packageMinutes: gmPkgMinutes ? Number(gmPkgMinutes) : null,
                      }),
                    })
                  );
                }}
                className="px-4 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
              >
                Mulai Timer
              </button>
            </div>
          </div>
        </div>
      )}

      {snackModalSession && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold">Tambah Tagihan Snack / Minuman</h3>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nominal Tambahan (Rp)</label>
              <input
                type="number"
                min={500}
                value={gmSnackAmount}
                onChange={(e) => setGmSnackAmount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSnackModalSession(null)}
                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const sess = snackModalSession;
                  setSnackModalSession(null);
                  runMutation(() =>
                    apiFetch(`/api/businesses/${business.id}/modules/gaming/sessions/${sess.id}/action`, {
                      method: 'POST',
                      body: JSON.stringify({ action: 'add_snack', snackAmount: gmSnackAmount }),
                    })
                  );
                }}
                className="px-4 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
              >
                Tambahkan
              </button>
            </div>
          </div>
        </div>
      )}

      {checkinModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold">
              Check-In Pengembalian · {checkinModal.customerName}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Denda Keterlambatan (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={checkinLate}
                  onChange={(e) => setCheckinLate(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Biaya Kerusakan Unit (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={checkinDamage}
                  onChange={(e) => setCheckinDamage(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCheckinModal(null)}
                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = checkinModal;
                  setCheckinModal(null);
                  runMutation(
                    () =>
                      apiFetch(`/api/businesses/${business.id}/modules/rental/contracts/${target.id}/checkin`, {
                        method: 'POST',
                        body: JSON.stringify({ lateFee: checkinLate, damageFee: checkinDamage }),
                      }),
                    'Unit sewa telah dikembalikan dan tersedia kembali.'
                  );
                }}
                className="px-4 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-md cursor-pointer"
              >
                Selesaikan Sewa
              </button>
            </div>
          </div>
        </div>
      )}

      {hotelCheckoutTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold">
              Check-Out Tamu · {hotelCheckoutTarget.guestName}
            </h3>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Biaya Tambahan (Minibar / Laundry / Kerusakan) (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={hotelExtraCharge}
                onChange={(e) => setHotelExtraCharge(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md font-mono-num"
              />
            </div>
            <div className="text-xs text-slate-500 font-mono-num">
              Total Akhir: {formatRupiah(hotelCheckoutTarget.totalAmount + (Number(hotelExtraCharge) || 0))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHotelCheckoutTarget(null)}
                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = hotelCheckoutTarget;
                  setHotelCheckoutTarget(null);
                  runMutation(
                    () =>
                      apiFetch(`/api/businesses/${business.id}/modules/hotel/bookings/${target.id}/checkout`, {
                        method: 'POST',
                        body: JSON.stringify({ additionalCharges: Number(hotelExtraCharge) || 0 }),
                      }),
                    'Check-out selesai. Status kamar berubah menjadi dibersihkan.'
                  );
                }}
                className="px-4 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
              >
                Konfirmasi Check-Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
