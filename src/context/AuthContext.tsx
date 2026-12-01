import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { api, getStoredToken, setStoredToken, removeStoredToken } from '../lib/api';
import type { User, UserRole } from '../types';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isInitialized: boolean;
  systemMeta: {
    county: string;
    countyCode: string;
    headquarters: string;
    docketsConfigured: number;
    storageEngine: string;
  } | null;
  login: (identifier: string, pass: string) => Promise<void>;
  setupAdmin: (data: any) => Promise<void>;
  logout: () => void;
  switchCadre: (email: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  hasRole: (...roles: UserRole[]) => boolean;
  isGovernor: boolean;
  isDeputyGovernor: boolean;
  isCECM: boolean;
  isSysAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(true);
  const [systemMeta, setSystemMeta] = useState<any>(null);

  const checkStatusAndUser = async () => {
    try {
      setLoading(true);
      const status = await api.getSystemStatus();
      setIsInitialized(status.initialized);
      setSystemMeta(status);

      const token = getStoredToken();
      if (token) {
        try {
          const me = await api.getMe();
          setUser(me.user);
        } catch {
          removeStoredToken();
          setUser(null);
        }
      } else {
        setUser(null);
      }
    } catch (err) {
      console.error('Initialization error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkStatusAndUser();
  }, []);

  const login = async (identifier: string, pass: string) => {
    const res = await api.login(identifier, pass);
    setStoredToken(res.token);
    setUser(res.user);
  };

  const setupAdmin = async (data: any) => {
    const res = await api.setupAdmin(data);
    setStoredToken(res.token);
    setUser(res.user);
    setIsInitialized(true);
  };

  const logout = () => {
    api.logoutUser().catch(() => {});
    removeStoredToken();
    setUser(null);
  };

  // Switch between authorized cadres for system verification
  const switchCadre = async (email: string) => {
    await login(email, 'EMC360@County2026');
  };

  const refreshUser = async () => {
    if (!getStoredToken()) return;
    try {
      const me = await api.getMe();
      setUser(me.user);
    } catch {
      logout();
    }
  };

  const hasPermission = (perm: string): boolean => {
    if (!user) return false;
    return user.permissions.includes(perm);
  };

  const hasRole = (...roles: UserRole[]): boolean => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  const isGovernor = user?.role === 'governor';
  const isDeputyGovernor = user?.role === 'deputy_governor';
  const isCECM = user?.role === 'cecm';
  const isSysAdmin = user?.role === 'sys_admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isInitialized,
        systemMeta,
        login,
        setupAdmin,
        logout,
        switchCadre,
        refreshUser,
        hasPermission,
        hasRole,
        isGovernor,
        isDeputyGovernor,
        isCECM,
        isSysAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
