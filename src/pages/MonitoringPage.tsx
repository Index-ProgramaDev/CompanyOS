import React, { useEffect, useState } from 'react';
import {
  Activity,
  Clock,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '../lib/api';
import { Avatar, Badge, Card, StatCard } from '../components/UI';
import { formatDate, formatDateTime, formatDuration, formatTime, SECTOR_LABELS } from '../lib/utils';

export function MonitoringPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/monitoring/team');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000);
    return () => window.clearInterval(t);
  }, []);

  if (loading && !data) {
    return <div className="p-10 text-center text-sm text-slate-400">Carregando monitoramento...</div>;
  }

  const team = data?.team || [];
  const onlineCount = team.filter((m: any) => m.live_status === 'online').length;
  const idleCount = team.filter((m: any) => m.live_status === 'idle').length;
  const totalActiveSec = team.reduce((s: number, m: any) => s + Number(m.active_seconds_today || 0), 0);
  const totalCompleted = team.reduce((s: number, m: any) => s + Number(m.tasks_completed || 0), 0);
  const totalOverdue = team.reduce((s: number, m: any) => s + Number(m.tasks_overdue || 0), 0);

  const chartData = (data?.weekly_aggregate || []).map((row: any) => ({
    day: formatDate(row.work_date).slice(0, 5),
    active: row.active_hours,
    idle: row.idle_hours,
  }));

  return (
    <div className="space-y-6">
      {/* Transparency Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-emerald-900">Monitoramento transparente da equipe</p>
            <p className="text-xs text-emerald-800/80">
              Separamos tempo de sessão, tempo ativo na plataforma e entregas realizadas. Sem captura de telas ou registro de teclas digitadas.
            </p>
          </div>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Atualizar
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Online agora"
          value={onlineCount}
          hint={`${idleCount} ausente(s) · ${team.length - onlineCount - idleCount} offline`}
          icon={<Activity className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="Tempo ativo hoje"
          value={formatDuration(totalActiveSec)}
          hint="Soma de atividade na plataforma"
          icon={<Clock className="w-5 h-5" />}
          tone="indigo"
        />
        <StatCard
          label="Entregas / Concluídas"
          value={totalCompleted}
          hint="Etapas e encaminhamentos concluídos"
          icon={<CheckCircle2 className="w-5 h-5" />}
          tone="sky"
        />
        <StatCard
          label="Pendências atrasadas"
          value={totalOverdue}
          hint="Atenção para redistribuição"
          icon={<AlertCircle className="w-5 h-5" />}
          tone={totalOverdue > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Team Realtime Cards */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Acompanhamento individual hoje</h3>
          <p className="text-xs text-slate-500">Presença, tempo ativo, ausências e entregas por integrante</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50/80 text-xs text-slate-500 uppercase tracking-wide border-b border-slate-100">
              <tr>
                <th className="px-5 py-3 font-semibold">Integrante</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Entrada / Saída</th>
                <th className="px-5 py-3 font-semibold">Tempo sessão</th>
                <th className="px-5 py-3 font-semibold">Ativo / Ausente</th>
                <th className="px-5 py-3 font-semibold">Última atividade</th>
                <th className="px-5 py-3 font-semibold text-right">Entregas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {team.map((m: any) => {
                const variant = m.live_status === 'online' ? 'emerald' : m.live_status === 'idle' ? 'amber' : 'slate';
                const label = m.live_status === 'online' ? 'Online' : m.live_status === 'idle' ? 'Ausente' : 'Offline';
                const activeRatio = m.total_seconds_today > 0
                  ? Math.round((m.active_seconds_today / m.total_seconds_today) * 100)
                  : 0;
                return (
                  <tr key={m.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.name} color={m.avatar_color} size="sm" />
                        <div>
                          <p className="font-semibold text-slate-900">{m.name}</p>
                          <p className="text-xs text-slate-500">{SECTOR_LABELS[m.sector]} · {m.role_title}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant={variant}>
                        <span className={`w-1.5 h-1.5 rounded-full ${m.live_status === 'online' ? 'bg-emerald-500' : m.live_status === 'idle' ? 'bg-amber-500' : 'bg-slate-400'}`} />
                        {label}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <div>Ent.: <span className="font-medium text-slate-800">{formatTime(m.first_login_today)}</span></div>
                      <div>Saída: <span className="font-medium text-slate-800">{formatTime(m.last_logout_today)}</span></div>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-slate-800">
                      {formatDuration(m.total_seconds_today)}
                    </td>
                    <td className="px-5 py-3.5 min-w-[160px]">
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-emerald-700 font-medium">{formatDuration(m.active_seconds_today)}</span>
                        <span className="text-amber-600">{formatDuration(m.idle_seconds_today)}</span>
                      </div>
                      <div className="w-full h-1.5 bg-amber-100 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${activeRatio}%` }} />
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {formatDateTime(m.last_activity_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs">
                      <div className="flex items-center justify-end gap-1.5">
                        <Badge variant="emerald">{m.tasks_completed} ok</Badge>
                        <Badge variant="sky">{m.tasks_pending} pend.</Badge>
                        {m.tasks_overdue > 0 && <Badge variant="rose">{m.tasks_overdue} atr.</Badge>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Bottom Row: Weekly Chart + Activity Log */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2 p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Histórico semanal da equipe</h3>
            <p className="text-xs text-slate-500">Horas ativas vs horas em ausência nos últimos 7 dias</p>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="active" name="Horas ativas" fill="#10B981" radius={[6, 6, 0, 0]} stackId="a" />
                <Bar dataKey="idle" name="Horas ausentes" fill="#F59E0B" radius={[6, 6, 0, 0]} stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Log de ações recentes</h3>
          <div className="space-y-3 max-h-[260px] overflow-y-auto kanban-scroll pr-1">
            {(data?.recent_logs || []).map((log: any) => (
              <div key={log.id} className="flex items-start gap-2.5 text-xs border-b border-slate-100 pb-2.5 last:border-0">
                <Avatar name={log.user_name || 'Sistema'} color={log.user_color || '#64748B'} size="xs" />
                <div className="min-w-0">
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
