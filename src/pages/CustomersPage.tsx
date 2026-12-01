import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { formatNumberId, formatRupiah } from '../shared/format.ts';
import { Icon } from '../components/Icon.tsx';

export const CustomersPage: React.FC<{ business: BusinessSummary }> = ({ business }) => {
  const { apiFetch } = useAuth();
  const [customers, setCustomers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [group, setGroup] = useState('Umum');
  const [creditLimit, setCreditLimit] = useState(0);

  const load = useCallback(async () => {
    const rows = await apiFetch(`/api/businesses/${business.id}/customers`);
    setCustomers(rows || []);
  }, [apiFetch, business.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/businesses/${business.id}/customers`, {
      method: 'POST',
      body: JSON.stringify({
        name,
        phone,
        email,
        address,
        customerGroup: group,
        creditLimit: Number(creditLimit) || 0,
      }),
    });
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setShowModal(false);
    await load();
  };

  const filtered = customers.filter(
    (c) =>
      !search.trim() ||
      c.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      (c.phone && c.phone.includes(search.trim()))
  );

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau nomor telepon pelanggan..."
          className="w-full sm:w-80 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
        />
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
        >
          <Icon name="person_add" className="text-[16px]" />
          <span>Tambah Pelanggan</span>
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="text-left px-4 py-3 font-medium">Nama Pelanggan</th>
              <th className="text-left px-4 py-3 font-medium">Telepon / Email</th>
              <th className="text-left px-4 py-3 font-medium">Grup</th>
              <th className="text-right px-4 py-3 font-medium">Poin Loyalitas</th>
              <th className="text-right px-4 py-3 font-medium">Limit Kredit</th>
              <th className="text-right px-4 py-3 font-medium">Piutang</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Belum ada data pelanggan.
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{c.name}</td>
                  <td className="px-4 py-3 text-slate-500">
                    <div>{c.phone || '-'}</div>
                    <div className="text-[11px]">{c.email || ''}</div>
                  </td>
                  <td className="px-4 py-3">{c.customerGroup}</td>
                  <td className="px-4 py-3 text-right font-mono-num">{formatNumberId(c.loyaltyPoints)}</td>
                  <td className="px-4 py-3 text-right font-mono-num">{formatRupiah(c.creditLimit)}</td>
                  <td className="px-4 py-3 text-right font-mono-num font-semibold text-amber-600 dark:text-amber-400">
                    {formatRupiah(c.receivableBalance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAdd}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-6 space-y-3 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">Tambah Pelanggan Baru</h3>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap *"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Nomor WhatsApp / Telepon"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Alamat"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 text-slate-500">Grup Pelanggan</label>
                <select
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                >
                  <option value="Umum">Umum</option>
                  <option value="Member">Member</option>
                  <option value="Grosir">Grosir</option>
                  <option value="VIP">VIP</option>
                </select>
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Limit Kredit (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan Pelanggan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
