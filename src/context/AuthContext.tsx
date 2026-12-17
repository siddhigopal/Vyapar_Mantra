import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiFetch, getStoredToken, setStoredToken, clearStoredToken } from '../lib/api';
import { useToast } from './ToastContext';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
}

export interface ShopProfile {
  id: string;
  name: string;
  category: string;
  phone?: string | null;
  address?: string | null;
  gstin?: string | null;
  currency?: string;
}

export interface IntegrationStatus {
  runtime?: string;
  nodeVersion?: string;
  dbConfigured?: boolean;
  dbMode: 'local' | 'postgres' | 'supabase' | 'unconfigured';
  persistence?: 'cloud-postgres' | 'not-configured' | 'persistent-disk';
  supabaseConfigured: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  ocrEngine: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  shop: ShopProfile | null;
  integrations: IntegrationStatus | null;
  loading: boolean;
  login: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  signup: (payload: {
    fullName: string;
    shopName: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
    shopCategory: string;
    includeSampleData: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setShop(null);
      try {
        const status = await apiFetch<IntegrationStatus>('/api/auth/integrations');
        setIntegrations(status);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
      return;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
      setShop(data.shop);
      setIntegrations(data.integrations);
    } catch {
      clearStoredToken();
      setUser(null);
      setShop(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    const handleUnauthorized = (ev: Event) => {
      const msg = (ev as CustomEvent<string>).detail || 'Session expired. Please sign in again.';
      setUser(null);
      setShop(null);
      showToast(msg, 'error');
    };
    window.addEventListener('vyaparmantra:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('vyaparmantra:unauthorized', handleUnauthorized);
  }, [showToast]);

  const login = async (email: string, password: string, rememberMe: boolean) => {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, rememberMe }),
    });
    setStoredToken(data.token, rememberMe);
    setUser(data.user);
    setShop(data.shop);
    await refreshMe();
  };

  const signup = async (payload: {
    fullName: string;
    shopName: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
    shopCategory: string;
    includeSampleData: boolean;
  }) => {
    const data = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(data.token, true);
    setUser(data.user);
    setShop(data.shop);
    await refreshMe();
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network failure on logout
    }
    clearStoredToken();
    setUser(null);
    setShop(null);
  };

  return (
    <AuthContext.Provider value={{ user, shop, integrations, loading, login, signup, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
