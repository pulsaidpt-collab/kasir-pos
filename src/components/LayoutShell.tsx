import React, { useState } from 'react';
import type { BranchItem, BusinessSummary } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { getBusinessTypeMeta, MODULES_CATALOG } from '../shared/businessConfig.ts';
import { Icon } from './Icon.tsx';

export interface NavItemDef {
  id: string;
  label: string;
  icon: string;
  moduleKey?: string;
  permission?: string;
}

interface LayoutShellProps {
  user: { name: string; email: string };
  businesses: BusinessSummary[];
  activeBusiness: BusinessSummary;
  onSwitchBusiness: (id: string) => void;
  onAddBusiness: () => void;
  activeBranchId: string;
  onChangeBranch: (id: string) => void;
  activePage: string;
  onNavigate: (page: string) => void;
  notifications: Array<{ id: string; title: string; message: string; isRead: boolean; createdAt: string }>;
  onMarkAllRead: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  user,
  businesses,
  activeBusiness,
  onSwitchBusiness,
  onAddBusiness,
  activeBranchId,
  onChangeBranch,
  activePage,
  onNavigate,
  notifications,
  onMarkAllRead,
  onLogout,
  children,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showNotif, setShowNotif] = useState(false);

  const perms = new Set(activeBusiness.role?.permissions || []);
  const can = (perm?: string) => {
    if (!perm) return true;
    if (activeBusiness.isOwner || perms.has('*')) return true;
    return perms.has(perm);
  };

  const hasModule = (modKey?: string) => {
    if (!modKey) return true;
    if (!activeBusiness.enabledModules.includes(modKey)) return false;
    if (activeBusiness.isOwner || activeBusiness.allowedModules === null) return true;
    return activeBusiness.allowedModules.includes(modKey);
  };

  const coreNav: NavItemDef[] = [
    { id: 'dashboard', label: 'Ringkasan', icon: 'dashboard' },
    { id: 'pos', label: 'Kasir', icon: 'point_of_sale', moduleKey: 'pos', permission: 'pos.view' },
    { id: 'transactions', label: 'Transaksi', icon: 'receipt_long', moduleKey: 'transactions', permission: 'transactions.view' },
    { id: 'products', label: 'Produk & Stok', icon: 'inventory_2', moduleKey: 'products', permission: 'products.view' },
    { id: 'purchases', label: 'Pembelian & Pemasok', icon: 'shopping_bag', moduleKey: 'purchases', permission: 'purchases.view' },
    { id: 'customers', label: 'Pelanggan', icon: 'group', moduleKey: 'customers', permission: 'customers.view' },
    { id: 'finance', label: 'Keuangan & Kas', icon: 'account_balance_wallet', moduleKey: 'finance', permission: 'finance.view_cash' },
    { id: 'reports', label: 'Laporan', icon: 'bar_chart', moduleKey: 'reports', permission: 'reports.view_sales' },
    { id: 'users', label: 'Pengguna & Pegawai', icon: 'admin_panel_settings', moduleKey: 'users', permission: 'users.view' },
    { id: 'settings', label: 'Pengaturan', icon: 'settings', permission: 'settings.view' },
  ];

  const industryModules = MODULES_CATALOG.filter(
    (m) => m.category === 'industri' && m.key !== 'wholesale' && hasModule(m.key)
  ).map((m) => ({
    id: `module:${m.key}`,
    label: m.label,
    icon: m.icon,
    moduleKey: m.key,
  }));

  const visibleCoreNav = coreNav.filter((item) => hasModule(item.moduleKey) && can(item.permission));
  const currentTitle =
    [...visibleCoreNav, ...industryModules].find((n) => n.id === activePage)?.label || 'Ringkasan';

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const bizTypeMeta = getBusinessTypeMeta(activeBusiness.businessType);

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="point_of_sale" className="text-blue-600 dark:text-blue-400 shrink-0" />
            {!collapsed && (
              <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                Universal POS
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            <Icon name={collapsed ? 'chevron_right' : 'chevron_left'} className="text-[18px]" />
          </button>
        </div>

        {!collapsed && (
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <select
                value={activeBusiness.id}
                onChange={(e) => {
                  if (e.target.value === '__new__') {
                    onAddBusiness();
                  } else {
                    onSwitchBusiness(e.target.value);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white focus:outline-none"
                aria-label="Pilih Usaha"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
                <option value="__new__">+ Tambah Usaha Baru</option>
              </select>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate px-0.5">
              {bizTypeMeta.label} · {activeBusiness.role?.name || 'Anggota'}
            </div>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {visibleCoreNav.map((item) => {
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-950/60 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon name={item.icon} className="text-[19px] shrink-0" filled={active} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}

        {industryModules.length > 0 && (
          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
            {!collapsed && (
              <div className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Modul Khusus Usaha
              </div>
            )}
            {industryModules.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileOpen(false);
                  }}
                  title={collapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon name={item.icon} className="text-[19px] shrink-0" filled={active} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        )}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 dark:text-white truncate">{user.name}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar"
              className="p-1.5 text-slate-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
            >
              <Icon name="logout" className="text-[18px]" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onLogout}
            title="Keluar"
            className="w-full flex justify-center p-2 text-slate-500 hover:text-red-600 cursor-pointer"
          >
            <Icon name="logout" className="text-[18px]" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-150 ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-68 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full">
            {SidebarContent}
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
              aria-label="Buka menu"
            >
              <Icon name="menu" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline truncate max-w-[160px]">
                {activeBusiness.name}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeBusiness.branches.length > 0 && (
              <select
                value={activeBranchId}
                onChange={(e) => onChangeBranch(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
                aria-label="Pilih Cabang"
              >
                {activeBusiness.branches.length > 1 && <option value="all">Semua Cabang</option>}
                {activeBusiness.branches.map((br: BranchItem) => (
                  <option key={br.id} value={br.id}>
                    {br.name}
                  </option>
                ))}
              </select>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotif((v) => !v)}
                className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                aria-label="Notifikasi"
              >
                <Icon name="notifications" className="text-[20px]" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 text-[10px] font-bold bg-red-600 text-white rounded px-1 leading-tight">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotif && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-lg z-40">
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifikasi Usaha</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Tandai dibaca
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 text-center">Belum ada notifikasi.</div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`p-3 text-xs ${!n.isRead ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}>
                          <div className="font-medium text-slate-900 dark:text-white">{n.title}</div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
              title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-[20px]" />
            </button>

            {can('pos.create') && hasModule('pos') && activePage !== 'pos' && (
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
              >
                <Icon name="point_of_sale" className="text-[16px]" />
                <span>Buka Kasir</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
};
