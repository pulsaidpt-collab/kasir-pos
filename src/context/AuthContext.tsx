import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';

export interface AppUserProfile {
  id: string;
  uid: string;
  email: string;
  name: string;
  isSuperAdmin: boolean;
  isActive: boolean;
}

export interface BranchItem {
  id: string;
  businessId: string;
  code: string;
  name: string;
  address?: string;
  phone?: string;
  isMain: boolean;
}

export interface WarehouseItem {
  id: string;
  businessId: string;
  branchId: string;
  code: string;
  name: string;
  location?: string;
  isDefault: boolean;
}

export interface BusinessSummary {
  id: string;
  name: string;
  businessType: string;
  address?: string;
  phone?: string;
  email?: string;
  currency: string;
  timezone: string;
  taxEnabled: boolean;
  taxName: string;
  taxRate: number;
  receiptHeader?: string;
  receiptFooter: string;
  receiptWidth: string;
  isOwner: boolean;
  role: { id: string; name: string; slug: string; isProtectedOwner: boolean; permissions: string[] } | null;
  enabledModules: string[];
  allowedModules: string[] | null;
  branches: BranchItem[];
  warehouses: WarehouseItem[];
}

interface AuthContextValue {
  firebaseUser: User | null;
  appUser: AppUserProfile | null;
  businesses: BusinessSummary[];
  activeBusinessId: string | null;
  setActiveBusinessId: (id: string) => void;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  apiFetch: <T = any>(path: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [appUser, setAppUser] = useState<AppUserProfile | null>(null);
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const apiFetch = useCallback(
    async <T = any>(path: string, options: RequestInit = {}): Promise<T> => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Sesi tidak aktif. Silakan masuk kembali.');
      }
      const token = await currentUser.getIdToken();
      const headers = new Headers(options.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(path, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Permintaan gagal (${res.status})`);
      }
      return data as T;
    },
    []
  );

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) {
      setAppUser(null);
      setBusinesses([]);
      setActiveBusinessId(null);
      setLoading(false);
      return;
    }
    try {
      setAuthError(null);
      const data = await apiFetch<{ user: AppUserProfile; businesses: BusinessSummary[] }>('/api/me');
      setAppUser(data.user);
      setBusinesses(data.businesses);
      setActiveBusinessId((prev) => {
        if (prev && data.businesses.some((b) => b.id === prev)) return prev;
        return data.businesses[0]?.id || null;
      });
    } catch (err: any) {
      setAuthError(err?.message || 'Gagal memuat akun.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setLoading(true);
        await refreshProfile();
      } else {
        setAppUser(null);
        setBusinesses([]);
        setActiveBusinessId(null);
        setLoading(false);
      }
    });
    return () => unsub();
  }, [refreshProfile]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      setAuthError(err?.message || 'Gagal masuk dengan Google.');
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        appUser,
        businesses,
        activeBusinessId,
        setActiveBusinessId,
        loading,
        authError,
        signInWithGoogle,
        logout,
        refreshProfile,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
