/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { BusinessSetupWizard } from './components/BusinessSetupWizard.tsx';
import { LayoutShell } from './components/LayoutShell.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { PosPage } from './pages/PosPage.tsx';
import { TransactionsPage } from './pages/TransactionsPage.tsx';
import { ProductsInventoryPage } from './pages/ProductsInventoryPage.tsx';
import { PurchasesPage } from './pages/PurchasesPage.tsx';
import { CustomersPage } from './pages/CustomersPage.tsx';
import { FinancePage } from './pages/FinancePage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { UsersEmployeesPage } from './pages/UsersEmployeesPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { IndustryModulePage, type VerticalModuleKey } from './pages/IndustryModulePage.tsx';

function MainApplication() {
  const {
    firebaseUser,
    appUser,
    businesses,
    activeBusinessId,
    setActiveBusinessId,
    loading,
    authError,
    logout,
    refreshProfile,
    apiFetch,
  } = useAuth();

  const [showNewBusinessWizard, setShowNewBusinessWizard] = useState(false);
  const [activeBranchId, setActiveBranchId] = useState<string>('all');
  const [activePage, setActivePage] = useState<string>('dashboard');
  const [notifications, setNotifications] = useState<
    Array<{ id: string; title: string; message: string; isRead: boolean; createdAt: string }>
  >([]);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === activeBusinessId) || businesses[0] || null,
    [businesses, activeBusinessId]
  );

  const loadBootstrap = useCallback(async () => {
    if (!activeBusiness) return;
    try {
      const boot = await apiFetch(`/api/businesses/${activeBusiness.id}/bootstrap`);
      setNotifications(boot.notifications || []);
      const branches = boot.branches || activeBusiness.branches || [];
      setActiveBranchId((prev) => {
        if (prev === 'all' && branches.length > 1) return 'all';
        if (branches.some((b: any) => b.id === prev)) return prev;
        return branches[0]?.id || 'all';
      });
    } catch {
      // Bootstrap errors are handled gracefully; individual pages report specific failures
    }
  }, [activeBusiness, apiFetch]);

  useEffect(() => {
    if (activeBusiness) {
      loadBootstrap();
    }
  }, [activeBusiness, loadBootstrap]);

  const handleMarkAllRead = async () => {
    if (!activeBusiness) return;
    await apiFetch(`/api/businesses/${activeBusiness.id}/notifications/read-all`, {
      method: 'POST',
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 gap-3">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-medium">Memuat sistem dan memeriksa sesi...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen />;
  }

  if (authError && businesses.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-red-600 dark:text-red-400">
            Gagal Memuat Data Akun
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">{authError}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={refreshProfile}
              className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (businesses.length === 0 || showNewBusinessWizard) {
    return (
      <BusinessSetupWizard
        onCompleted={async () => {
          setShowNewBusinessWizard(false);
          setActivePage('dashboard');
          await refreshProfile();
        }}
        onCancel={businesses.length > 0 ? () => setShowNewBusinessWizard(false) : undefined}
      />
    );
  }

  if (!activeBusiness) {
    return null;
  }

  const renderPage = () => {
    if (activePage.startsWith('module:')) {
      const moduleKey = activePage.replace('module:', '') as VerticalModuleKey;
      return (
        <IndustryModulePage
          business={activeBusiness}
          activeBranchId={activeBranchId}
          moduleKey={moduleKey}
        />
      );
    }

    switch (activePage) {
      case 'pos':
        return <PosPage business={activeBusiness} activeBranchId={activeBranchId} />;
      case 'transactions':
        return <TransactionsPage business={activeBusiness} activeBranchId={activeBranchId} />;
      case 'products':
        return <ProductsInventoryPage business={activeBusiness} activeBranchId={activeBranchId} />;
      case 'purchases':
        return <PurchasesPage business={activeBusiness} activeBranchId={activeBranchId} />;
      case 'customers':
        return <CustomersPage business={activeBusiness} />;
      case 'finance':
        return <FinancePage business={activeBusiness} activeBranchId={activeBranchId} />;
      case 'reports':
        return <ReportsPage business={activeBusiness} activeBranchId={activeBranchId} />;
      case 'users':
        return <UsersEmployeesPage business={activeBusiness} />;
      case 'settings':
        return (
          <SettingsPage
            business={activeBusiness}
            onRefresh={async () => {
              await refreshProfile();
              await loadBootstrap();
            }}
          />
        );
      case 'dashboard':
      default:
        return (
          <DashboardPage
            business={activeBusiness}
            activeBranchId={activeBranchId}
            onNavigate={setActivePage}
          />
        );
    }
  };

  return (
    <LayoutShell
      user={{
        name: appUser?.name || firebaseUser.displayName || 'Pengguna',
        email: appUser?.email || firebaseUser.email || '',
      }}
      businesses={businesses}
      activeBusiness={activeBusiness}
      onSwitchBusiness={(id) => {
        setActiveBusinessId(id);
        setActivePage('dashboard');
      }}
      onAddBusiness={() => setShowNewBusinessWizard(true)}
      activeBranchId={activeBranchId}
      onChangeBranch={setActiveBranchId}
      activePage={activePage}
      onNavigate={setActivePage}
      notifications={notifications}
      onMarkAllRead={handleMarkAllRead}
      onLogout={logout}
    >
      {renderPage()}
    </LayoutShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MainApplication />
      </AuthProvider>
    </ThemeProvider>
  );
}
