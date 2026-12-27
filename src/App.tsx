import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { PageKey } from './types';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { TeamPage } from './pages/TeamPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { IndicatorsPage } from './pages/IndicatorsPage';
import { CrmPage } from './pages/CrmPage';
import { DelegatedClientsPage } from './pages/DelegatedClientsPage';
import { ProductionPage } from './pages/ProductionPage';
import { SettingsPage } from './pages/SettingsPage';

function defaultPageForSector(sector: string): PageKey {
  if (sector === 'admin') return 'dashboard';
  if (sector === 'marketing') return 'crm';
  return 'production';
}

function AppRouter() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState<PageKey>('dashboard');

  useEffect(() => {
    if (user) {
      setPage(defaultPageForSector(user.sector));
    }
  }, [user?.id, user?.sector]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7FB]">
        <div className="text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white font-bold flex items-center justify-center mx-auto animate-pulse">
            CO
          </div>
          <p className="text-xs font-medium text-slate-500">Carregando Company OS...</p>
        </div>
      </div>
    );
  }

  if (!user) return <LoginPage />;

  // Frontend guard mirroring strict backend RBAC
  const isAdmin = user.sector === 'admin';
  const allowed: Record<PageKey, boolean> = {
    dashboard: isAdmin,
    team: isAdmin,
    monitoring: isAdmin,
    indicators: isAdmin || user.permissions?.indicators === 'own',
    crm: isAdmin || user.sector === 'marketing',
    production: isAdmin || user.sector === 'production',
    delegated: isAdmin,
    settings: isAdmin,
  };

  const activePage = allowed[page] ? page : defaultPageForSector(user.sector);

  return (
    <Layout activePage={activePage} onNavigate={setPage}>
      {activePage === 'dashboard' && <DashboardPage onNavigate={setPage} />}
      {activePage === 'team' && <TeamPage />}
      {activePage === 'monitoring' && <MonitoringPage />}
      {activePage === 'indicators' && <IndicatorsPage />}
      {activePage === 'crm' && <CrmPage />}
      {activePage === 'delegated' && <DelegatedClientsPage onNavigate={setPage} />}
      {activePage === 'production' && <ProductionPage />}
      {activePage === 'settings' && <SettingsPage />}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
