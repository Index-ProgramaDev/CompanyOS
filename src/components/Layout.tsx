import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Activity,
  BarChart3,
  Briefcase,
  Kanban,
  UserCheck,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageKey } from '../types';
import { Avatar, Badge } from './UI';
import { SECTOR_LABELS } from '../lib/utils';

interface NavItem {
  key: PageKey;
  label: string;
  group: 'GERENCIAMENTO' | 'OPERAÇÃO';
  icon: React.ReactNode;
  visible: boolean;
}

const PAGE_TITLES: Record<PageKey, { title: string; subtitle: string }> = {
  dashboard: { title: 'Visão Geral', subtitle: 'Acompanhe pessoas, oportunidades e entregas em um só lugar' },
  team: { title: 'Equipe & Acessos', subtitle: 'Gerencie contas privadas, setores, permissões e capacidade semanal' },
  monitoring: { title: 'Atividades & Monitoramento', subtitle: 'Presença transparente, tempo ativo, ausências e entregas' },
  indicators: { title: 'Indicadores', subtitle: 'Métricas de conversão, receita, produção e desempenho' },
  crm: { title: 'Comercial / CRM', subtitle: 'Pipeline de leads, abordagens, importação e encaminhamentos' },
  production: { title: 'Produção', subtitle: 'Projetos ativos, entregas, etapas e carga de trabalho da equipe' },
  delegated: { title: 'Clientes Delegados', subtitle: 'Leads encaminhados pelo Marketing, negociações e contratos' },
  settings: { title: 'Configurações', subtitle: 'Parâmetros gerais e transparência de monitoramento' },
};

export function Layout({
  activePage,
  onNavigate,
  children,
}: {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  children: React.ReactNode;
}) {
  const { user, companyName, monitoringNotice, liveStatus, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const isAdmin = user.sector === 'admin';
  const isMarketing = user.sector === 'marketing';
  const isProduction = user.sector === 'production';
  const canIndicators = isAdmin || user.permissions?.indicators === 'own';

  const navItems: NavItem[] = [
    {
      key: 'dashboard',
      label: 'Visão geral',
      group: 'GERENCIAMENTO',
      icon: <LayoutDashboard className="w-[18px] h-[18px]" />,
      visible: isAdmin,
    },
    {
      key: 'team',
      label: 'Equipe',
      group: 'GERENCIAMENTO',
      icon: <Users className="w-[18px] h-[18px]" />,
      visible: isAdmin,
    },
    {
      key: 'monitoring',
      label: 'Atividades',
      group: 'GERENCIAMENTO',
      icon: <Activity className="w-[18px] h-[18px]" />,
      visible: isAdmin,
    },
    {
      key: 'indicators',
      label: 'Indicadores',
      group: 'GERENCIAMENTO',
      icon: <BarChart3 className="w-[18px] h-[18px]" />,
      visible: canIndicators,
    },
    {
      key: 'crm',
      label: 'Comercial',
      group: 'OPERAÇÃO',
      icon: <Briefcase className="w-[18px] h-[18px]" />,
      visible: isAdmin || isMarketing,
    },
    {
      key: 'production',
      label: 'Produção',
      group: 'OPERAÇÃO',
      icon: <Kanban className="w-[18px] h-[18px]" />,
      visible: isAdmin || isProduction,
    },
    {
      key: 'delegated',
      label: 'Clientes delegados',
      group: 'OPERAÇÃO',
      icon: <UserCheck className="w-[18px] h-[18px]" />,
      visible: isAdmin,
    },
    {
      key: 'settings',
      label: 'Configurações',
      group: 'OPERAÇÃO',
      icon: <Settings className="w-[18px] h-[18px]" />,
      visible: isAdmin,
    },
  ];

  const managementItems = navItems.filter((i) => i.group === 'GERENCIAMENTO' && i.visible);
  const operationItems = navItems.filter((i) => i.group === 'OPERAÇÃO' && i.visible);

  const sectorBadgeVariant = isAdmin ? 'indigo' : isMarketing ? 'sky' : 'violet';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/80">
      {/* Brand */}
      <div className="px-5 py-5 flex items-center justify-between border-b border-slate-100">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-sm shrink-0">
            CO
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-slate-900 truncate uppercase">
              {companyName}
            </p>
            <div className="mt-0.5">
              <Badge variant={sectorBadgeVariant}>{SECTOR_LABELS[user.sector]}</Badge>
            </div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 rounded-lg text-slate-400 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-6">
        {managementItems.length > 0 && (
          <div>
            <p className="px-3 mb-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Gerenciamento
            </p>
            <div className="space-y-0.5">
              {managementItems.map((item) => {
                const active = activePage === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      onNavigate(item.key);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                      active
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className={active ? 'text-indigo-600' : 'text-slate-400'}>{item.icon}</span>
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {operationItems.length > 0 && (
          <div>
            <p className="px-3 mb-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Operação
            </p>
            <div className="space-y-0.5">
              {operationItems.map((item) => {
                const active = activePage === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      onNavigate(item.key);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                      active
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className={active ? 'text-indigo-600' : 'text-slate-400'}>{item.icon}</span>
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Transparent monitoring notice */}
      <div className="px-4 py-3 mx-3 mb-3 rounded-xl bg-slate-50 border border-slate-200/70">
        <div className="flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-relaxed text-slate-500">{monitoringNotice}</p>
        </div>
      </div>

      {/* User Footer */}
      <div className="p-3 border-t border-slate-100">
        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg">
          <Avatar name={user.name} color={user.avatar_color} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="text-[11px] text-slate-500 truncate">{user.role_title}</p>
          </div>
          <button
            onClick={logout}
            title="Sair"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const meta = PAGE_TITLES[activePage];

  return (
    <div className="min-h-screen flex bg-[#F6F7FB]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[260px] h-full shadow-2xl">{SidebarContent}</div>
          <div className="flex-1 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base lg:text-lg font-bold text-slate-900 truncate">{meta.title}</h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-slate-50 border border-slate-200/80">
              <span
                className={`w-2 h-2 rounded-full ${
                  liveStatus === 'online' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span className="text-[11px] sm:text-xs font-medium text-slate-700">
                {liveStatus === 'online' ? 'Ativo' : 'Ausente'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-7 max-w-[1440px] w-full mx-auto pb-20 lg:pb-7">{children}</main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-2 py-1.5 flex items-center justify-around safe-area-bottom">
          {[...managementItems, ...operationItems].slice(0, 5).map((item) => {
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                onClick={() => onNavigate(item.key)}
                className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-semibold transition min-w-[56px] ${
                  active ? 'text-indigo-600 bg-indigo-50/80' : 'text-slate-500'
                }`}
              >
                <span className={active ? 'text-indigo-600' : 'text-slate-400'}>{item.icon}</span>
                <span className="truncate max-w-[62px]">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
