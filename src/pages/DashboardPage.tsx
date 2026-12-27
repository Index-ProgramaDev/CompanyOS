import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  Users,
  Kanban,
  AlertTriangle,
  DollarSign,
  UserCheck,
  ArrowUpRight,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../lib/api';
import { PageKey } from '../types';
import { Avatar, Badge, Card, StatCard } from '../components/UI';
import { formatCurrency, formatDateTime, formatDuration, SECTOR_LABELS } from '../lib/utils';

export function DashboardPage({ onNavigate }: { onNavigate: (p: PageKey) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/api/indicators/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-white border border-slate-200" />
        ))}
      </div>
    );
  }

  const pipelineData = [
    { name: 'Novos', total: data.leads.stage_novo || 0 },
    { name: 'Abordagem', total: data.leads.stage_abordagem || 0 },
    { name: 'Interessados', total: data.leads.stage_interessado || 0 },
    { name: 'Reunião', total: data.leads.stage_reuniao || 0 },
    { name: 'Encaminhados', total: data.leads.stage_encaminhado || 0 },
    { name: 'Fechados', total: data.leads.stage_fechado || 0 },
  ];

  const onlineCount = (data.online_team || []).filter((m: any) => m.live_status === 'online').length;

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Faturamento Fechado"
          value={formatCurrency(data.contracts.total_revenue)}
          hint={`${data.contracts.closed_contracts || 0} contratos fechados`}
          icon={<DollarSign className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="Pipeline Comercial"
          value={formatCurrency(data.leads.pipeline_value)}
          hint={`${data.leads.total_leads || 0} leads · ${data.leads.stage_encaminhado || 0} encaminhados`}
          icon={<TrendingUp className="w-5 h-5" />}
          tone="indigo"
        />
        <StatCard
          label="Projetos Ativos"
          value={(data.projects.queue_projects || 0) + (data.projects.active_projects || 0) + (data.projects.review_projects || 0)}
          hint={`${data.projects.completed_projects || 0} entregues no total`}
          icon={<Kanban className="w-5 h-5" />}
          tone="violet"
        />
        <StatCard
          label="Alertas / Atrasos"
          value={data.projects.overdue_projects || 0}
          hint={`${onlineCount} de ${(data.online_team || []).length} membros online agora`}
          icon={<AlertTriangle className="w-5 h-5" />}
          tone={data.projects.overdue_projects > 0 ? 'rose' : 'sky'}
        />
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Pipeline Chart */}
        <Card className="xl:col-span-2 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Pipeline Comercial</h3>
              <p className="text-xs text-slate-500">Distribuição atual de leads por etapa</p>
            </div>
            <button
              onClick={() => onNavigate('crm')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
            >
              Abrir Comercial <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pipelineData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#F8FAFC' }}
                  contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="total" name="Leads" fill="#4F46E5" radius={[8, 8, 0, 0]} maxBarSize={46} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Online Team */}
        <Card className="p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Equipe em tempo real</h3>
              <p className="text-xs text-slate-500">Sessões registradas hoje</p>
            </div>
            <button
              onClick={() => onNavigate('monitoring')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
            >
              Detalhes <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-3 flex-1">
            {(data.online_team || []).map((m: any) => {
              const badgeVariant =
                m.live_status === 'online' ? 'emerald' : m.live_status === 'idle' ? 'amber' : 'slate';
              const badgeLabel =
                m.live_status === 'online' ? 'Online' : m.live_status === 'idle' ? 'Ausente' : 'Offline';
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={m.name} color={m.avatar_color} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{m.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {SECTOR_LABELS[m.sector]} · {formatDuration(m.total_seconds_today)}
                      </p>
                    </div>
                  </div>
                  <Badge variant={badgeVariant}>{badgeLabel}</Badge>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Carga de Trabalho */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Carga da Produção</h3>
              <p className="text-xs text-slate-500">Por horas estimadas vs capacidade</p>
            </div>
            <button
              onClick={() => onNavigate('production')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Redistribuir
            </button>
          </div>
          <div className="space-y-4">
            {(data.dev_workload || []).map((dev: any) => {
              const barColor =
                dev.utilization_pct >= 85
                  ? 'bg-rose-500'
                  : dev.utilization_pct >= 65
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
              return (
                <div key={dev.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar name={dev.name} color={dev.avatar_color} size="xs" />
                      <span className="font-semibold text-slate-800 truncate">{dev.name}</span>
                    </div>
                    <span className="text-slate-500 shrink-0">
                      {dev.active_projects} proj. · {dev.estimated_hours}h ({dev.utilization_pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${dev.utilization_pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Clientes Delegados Recentes */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">Clientes Delegados</h3>
            </div>
            <button
              onClick={() => onNavigate('delegated')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Ver todos
            </button>
          </div>
          <div className="space-y-2.5">
            {(data.delegated_recent || []).map((c: any) => (
              <div key={c.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{c.company_name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    Indicado por {c.referred_by_name || 'Marketing'}
                  </p>
                </div>
                <Badge variant={c.status === 'ativo' ? 'emerald' : c.status === 'perdido' ? 'rose' : 'indigo'}>
                  {c.status === 'ativo' ? 'Fechado' : c.status === 'perdido' ? 'Perdido' : 'Negociando'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        {/* Atividades Recentes */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900">Atividades recentes</h3>
            </div>
            <Users className="w-4 h-4 text-slate-300" />
          </div>
          <div className="space-y-3">
            {(data.recent_logs || []).slice(0, 6).map((log: any) => (
              <div key={log.id} className="flex items-start gap-2.5 text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-slate-700 leading-snug">{log.description}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{formatDateTime(log.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
