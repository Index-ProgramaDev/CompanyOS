import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { api, getStoredToken, setStoredToken } from '../lib/api';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  companyName: string;
  monitoringNotice: string;
  liveStatus: 'online' | 'idle';
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState('Company OS');
  const [monitoringNotice, setMonitoringNotice] = useState(
    'Monitoramento transparente ativo: registramos apenas tempo de sessão, atividade na plataforma e entregas.'
  );
  const [idleMinutes, setIdleMinutes] = useState(5);
  const [liveStatus, setLiveStatus] = useState<'online' | 'idle'>('online');
  const lastActivityRef = useRef<number>(Date.now());

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api.get('/api/auth/me');
      setUser(data.user);
      if (data.company_name) setCompanyName(data.company_name);
      if (data.monitoring_notice) setMonitoringNotice(data.monitoring_notice);
      if (data.idle_timeout_minutes) setIdleMinutes(Number(data.idle_timeout_minutes));
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Monitoramento transparente (sem captura de tela ou keylogger)
  useEffect(() => {
    if (!user) return;

    const markActive = () => {
      lastActivityRef.current = Date.now();
      setLiveStatus('online');
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const intervalMs = 30_000;
    const timer = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      const isActive = idleMs < idleMinutes * 60_000 && !document.hidden;
      setLiveStatus(isActive ? 'online' : 'idle');
      api.post('/api/monitoring/heartbeat', {
        active: isActive,
        elapsed_seconds: intervalMs / 1000,
      }).catch(() => {});
    }, intervalMs);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.clearInterval(timer);
    };
  }, [user, idleMinutes]);

  const login = async (email: string, password: string) => {
    const data = await api.post('/api/auth/login', { email, password });
    setStoredToken(data.token);
    setUser(data.user);
    if (data.monitoring_notice) setMonitoringNotice(data.monitoring_notice);
    if (data.idle_timeout_minutes) setIdleMinutes(Number(data.idle_timeout_minutes));
    lastActivityRef.current = Date.now();
    setLiveStatus('online');
    return data.user as User;
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, companyName, monitoringNotice, liveStatus, login, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return ctx;
}
