import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  DollarSign,
  Users,
  Calendar,
  Kanban,
  CheckCircle2,
  AlertTriangle,
  Upload,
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
import { Avatar, Badge, Card, StatCard } from '../components/UI';
import { formatCurrency } from '../lib/utils';

export function IndicatorsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get('/api/indicators')
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-10 text-center text-sm text-slate-400">Carregando indicadores...</div>;
  if (error) return <Card className="p-8 text-center text-sm text-rose-600">{error}</Card>;
  if (!data) return null;

  const { scope, sector, kpis, funnel, marketing_performance, production_performance } = data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Badge variant={scope === 'all' ? 'indigo' : 'sky'}>
          {scope === 'all' ? 'Visão completa da empresa' : 'Seus indicadores individuais'}
        </Badge>
      </div>

      {scope === 'all' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard label="Faturamento" value={formatCurrency(kpis.revenue)} hint={`${kpis.contracts_closed || 0} contratos fechados`} icon={<DollarSign className="w-5 h-5" />} tone="emerald" />
            <StatCard label="Leads Importados" value={kpis.leads_imported || 0} hint={`${kpis.total_leads || 0} leads totais`} icon={<Upload className="w-5 h-5" />} tone="sky" />
            <StatCard label="Abordados / Qualificados" value={`${kpis.leads_approached || 0} / ${kpis.leads_qualified || 0}`} hint={`${kpis.clients_forwarded || 0} encaminhados`} icon={<Users className="w-5 h-5" />} tone="indigo" />
            <StatCard label="Reuniões Agendadas" value={kpis.meetings_scheduled || 0} hint="Com data definida" icon={<Calendar className="w-5 h-5" />} tone="violet" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard label="Projetos em Andamento" value={kpis.projects_in_progress || 0} icon={<Kanban className="w-5 h-5" />} tone="indigo" />
            <StatCard label="Projetos Atrasados" value={kpis.projects_overdue || 0} icon={<AlertTriangle className="w-5 h-5" />} tone={kpis.projects_overdue > 0 ? 'rose' : 'emerald'} />
            <StatCard label="Projetos Entregues" value={kpis.projects_delivered || 0} icon={<CheckCircle2 className="w-5 h-5" />} tone="emerald" />
          </div>

          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" /> Funil comercial consolidado
            </h3>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnel || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                  <Bar dataKey="count" name="Leads" fill="#4F46E5" radius={[8, 8, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card className="overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">Desempenho — Marketing</h3>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Membro</th>
                    <th className="px-3 py-2.5 text-center">Leads</th>
                    <th className="px-3 py-2.5 text-center">Qualif.</th>
                    <th className="px-3 py-2.5 text-center">Encam.</th>
                    <th className="px-3 py-2.5 text-center">Fechados</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(marketing_performance || []).map((m: any) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3 flex items-center gap-2 font-semibold text-slate-800">
                        <Avatar name={m.name} color={m.avatar_color} size="xs" /> {m.name}
                      </td>
                      <td className="px-3 py-3 text-center">{m.total_leads}</td>
                      <td className="px-3 py-3 text-center">{m.qualified || 0}</td>
                      <td className="px-3 py-3 text-center font-semibold text-indigo-600">{m.forwarded || 0}</td>
                      <td className="px-3 py-3 text-center font-semibold text-emerald-600">{m.closed || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            <Card className="overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">Desempenho — Produção</h3>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Desenvolvedor</th>
                    <th className="px-3 py-2.5 text-center">Ativos</th>
                    <th className="px-3 py-2.5 text-center">Horas</th>
                    <th className="px-3 py-2.5 text-center">Atrasados</th>
                    <th className="px-3 py-2.5 text-center">Entregues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(production_performance || []).map((p: any) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 flex items-center gap-2 font-semibold text-slate-800">
                        <Avatar name={p.name} color={p.avatar_color} size="xs" /> {p.name}
                      </td>
                      <td className="px-3 py-3 text-center">{p.active || 0}</td>
                      <td className="px-3 py-3 text-center">{p.active_hours || 0}h</td>
                      <td className="px-3 py-3 text-center">
                        <Badge variant={p.overdue > 0 ? 'rose' : 'slate'}>{p.overdue || 0}</Badge>
                      </td>
                      <td className="px-3 py-3 text-center font-semibold text-emerald-600">{p.delivered || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </>
      )}

      {scope === 'own' && sector === 'marketing' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard label="Meus Leads" value={kpis.total_leads || 0} icon={<Users className="w-5 h-5" />} tone="indigo" />
            <StatCard label="Qualificados" value={kpis.leads_qualified || 0} icon={<BarChart3 className="w-5 h-5" />} tone="sky" />
            <StatCard label="Encaminhados ao Admin" value={kpis.clients_forwarded || 0} icon={<CheckCircle2 className="w-5 h-5" />} tone="emerald" />
            <StatCard label="Reuniões Agendadas" value={kpis.meetings_scheduled || 0} icon={<Calendar className="w-5 h-5" />} tone="violet" />
          </div>
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Meu pipeline atual</h3>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnel || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Leads" fill="#0EA5E9" radius={[8, 8, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      )}

      {scope === 'own' && sector === 'production' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard label="Meus Projetos Ativos" value={kpis.projects_in_progress || 0} hint={`${kpis.active_hours || 0}h estimadas`} icon={<Kanban className="w-5 h-5" />} tone="indigo" />
          <StatCard label="Projetos Atrasados" value={kpis.projects_overdue || 0} icon={<AlertTriangle className="w-5 h-5" />} tone={kpis.projects_overdue > 0 ? 'rose' : 'emerald'} />
          <StatCard label="Entregues" value={kpis.projects_delivered || 0} icon={<CheckCircle2 className="w-5 h-5" />} tone="emerald" />
          <StatCard label="Etapas Concluídas" value={`${kpis.tasks_completed || 0} / ${kpis.tasks_total || 0}`} icon={<BarChart3 className="w-5 h-5" />} tone="violet" />
        </div>
      )}
    </div>
  );
}
