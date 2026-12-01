import React, { useState } from 'react';
import { BUSINESS_TYPES, MODULES_CATALOG, getBusinessTypeMeta } from '../shared/businessConfig.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { Icon } from './Icon.tsx';

interface BusinessSetupWizardProps {
  onCompleted: () => Promise<void>;
  onCancel?: () => void;
}

export const BusinessSetupWizard: React.FC<BusinessSetupWizardProps> = ({ onCompleted, onCancel }) => {
  const { apiFetch, setActiveBusinessId } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('minimarket');
  const [typeFilter, setTypeFilter] = useState('Semua');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRate, setTaxRate] = useState(11);
  const [branchName, setBranchName] = useState('Cabang Pusat');
  const [warehouseName, setWarehouseName] = useState('Gudang Utama');
  const [enabledModules, setEnabledModules] = useState<string[]>(getBusinessTypeMeta('minimarket').defaultModules);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = ['Semua', ...Array.from(new Set(BUSINESS_TYPES.map((b) => b.category)))];
  const filteredTypes =
    typeFilter === 'Semua' ? BUSINESS_TYPES : BUSINESS_TYPES.filter((b) => b.category === typeFilter);

  const handleSelectType = (typeId: string) => {
    setBusinessType(typeId);
    setEnabledModules(getBusinessTypeMeta(typeId).defaultModules);
  };

  const toggleModule = (key: string) => {
    setEnabledModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Nama usaha wajib diisi.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ business: { id: string } }>('/api/businesses', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          businessType,
          address: address.trim(),
          phone: phone.trim(),
          taxEnabled,
          taxRate: Number(taxRate) || 11,
          branchName: branchName.trim() || 'Cabang Pusat',
          warehouseName: warehouseName.trim() || 'Gudang Utama',
          enabledModules,
        }),
      });
      setActiveBusinessId(res.business.id);
      await onCompleted();
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat usaha baru.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateDemo = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ business: { id: string } }>('/api/businesses/demo', {
        method: 'POST',
        body: JSON.stringify({
          businessType,
          name: name.trim() || undefined,
        }),
      });
      setActiveBusinessId(res.business.id);
      await onCompleted();
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat usaha demo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Konfigurasi Usaha Baru
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Langkah {step} dari 3 · Engine modul akan menyesuaikan alur kerja usaha Anda secara otomatis.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={handleCreateDemo}
              className="px-3 py-1.5 text-xs font-medium border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Isi Data Demo Cepat
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                Batal
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="p-6 space-y-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama Usaha *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Minimarket Berkah Jaya atau Kopi Senja"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pilih Bidang Usaha (29 Kategori)
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setTypeFilter(cat)}
                        className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                          typeFilter === cat
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
                  {filteredTypes.map((bt) => {
                    const selected = businessType === bt.id;
                    return (
                      <button
                        key={bt.id}
                        type="button"
                        onClick={() => handleSelectType(bt.id)}
                        className={`text-left p-3 rounded-md border transition-colors cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="text-sm font-medium text-slate-900 dark:text-white">
                          {bt.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                          {bt.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Alamat Usaha
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Jl. Merdeka No. 10, Jakarta"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nomor Telepon / WhatsApp
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Cabang Utama
                </label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Gudang Utama
                </label>
                <input
                  type="text"
                  value={warehouseName}
                  onChange={(e) => setWarehouseName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div className="flex items-end gap-4">
                <label className="flex items-center gap-2 text-sm cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={taxEnabled}
                    onChange={(e) => setTaxEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Aktifkan Pajak (PPN)</span>
                </label>
                {taxEnabled && (
                  <div className="w-24">
                    <label className="block text-[11px] text-slate-500 mb-0.5">Tarif (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={taxRate}
                      onChange={(e) => setTaxRate(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md tabular-nums"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Modul yang dipilih menentukan menu dan fitur yang aktif untuk usaha{' '}
                <strong className="text-slate-900 dark:text-white">{name || getBusinessTypeMeta(businessType).label}</strong>. Anda dapat mengubahnya kapan saja di Pengaturan tanpa menghapus data historis.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {MODULES_CATALOG.map((mod) => {
                  const checked = enabledModules.includes(mod.key);
                  return (
                    <label
                      key={mod.key}
                      className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
                        checked
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 dark:border-blue-500'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleModule(mod.key)}
                        className="mt-0.5 rounded border-slate-300 text-blue-600"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Icon name={mod.icon} className="text-[16px] text-slate-500" />
                          <span>{mod.label}</span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{mod.description}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                  className="px-4 py-2 text-sm font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Kembali
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {step < 3 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 1 && !name.trim()) {
                      setError('Silakan isi Nama Usaha terlebih dahulu.');
                      return;
                    }
                    setError(null);
                    setStep((s) => (s === 1 ? 2 : 3));
                  }}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
                >
                  Lanjutkan
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Selesaikan & Mulai Usaha'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
