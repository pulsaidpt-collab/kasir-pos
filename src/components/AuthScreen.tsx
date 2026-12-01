import React from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { Icon } from './Icon.tsx';

export const AuthScreen: React.FC = () => {
  const { signInWithGoogle, authError } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between">
      <header className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Icon name="point_of_sale" className="text-blue-600 dark:text-blue-400" />
          <span className="font-display font-bold text-lg tracking-tight whitespace-nowrap">
            Universal POS Indonesia
          </span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-800 rounded-md hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
        >
          <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-[18px]" />
          <span>{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-7 space-y-5">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400 tracking-wide">
              Platform Manajemen Usaha Multi-Bisnis
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              Satu sistem kasir dan operasional untuk seluruh jenis usaha Anda.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Kelola toko retail, minimarket, restoran, kafe, laundry, barbershop, bengkel, rental, game center, hingga penginapan dari satu akun terpusat dengan kontrol cabang, stok gudang, pembukuan kas, dan hak akses pengguna granular.
            </p>
            <div className="pt-2 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              <div>Kasir cepat &amp; barcode scanner</div>
              <div>Buku besar stok multi-gudang</div>
              <div>Laporan laba kotor, kas &amp; piutang</div>
              <div>29 jenis usaha &amp; modul dinamis</div>
            </div>
          </div>

          <div className="md:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Masuk ke Akun Usaha
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gunakan akun Google Anda untuk mengakses dashboard, kasir, atau membuat usaha baru.
              </p>
            </div>

            {authError && (
              <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full inline-flex items-center justify-center gap-3 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
            >
              <Icon name="login" className="text-[18px]" />
              <span>Masuk dengan Google</span>
            </button>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
              <div>Mendukung satu akun untuk banyak cabang dan banyak bidang usaha sekaligus.</div>
              <div>Undangan staf otomatis aktif saat staf masuk dengan email terdaftar.</div>
            </div>
          </div>
        </div>
      </main>

      <footer className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
        <span>Universal POS Indonesia</span>
        <span>Bahasa Indonesia · IDR · Asia/Jakarta</span>
      </footer>
    </div>
  );
};
