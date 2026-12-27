import React, { useEffect, useState } from 'react';
import { UserCheck, History, Kanban, CheckCircle2, XCircle, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { Contract, DelegatedClient, LeadInteraction, PageKey, User } from '../types';
import { Avatar, Badge, Card, Modal, Toast } from '../components/UI';
import { formatCurrency, formatDateTime, PROJECT_STATUS_LABELS } from '../lib/utils';

export function DelegatedClientsPage({ onNavigate }: { onNavigate: (p: PageKey) => void }) {
  const [clients, setClients] = useState<DelegatedClient[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [devs, setDevs] = useState<Partial<User>[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // History modal
  const [selected, setSelected] = useState<any>(null);
  const [historyData, setHistoryData] = useState<{ interactions: LeadInteraction[]; contracts: Contract[]; projects: any[] } | null>(null);

  // Create project from closed client
  const [projectClient, setProjectClient] = useState<DelegatedClient | null>(null);
  const [projForm, setProjForm] = useState({
    name: '',
    briefing: '',
    scope: '',
    responsible_id: '',
    due_date: '',
    priority: 'media',
    complexity: 'media',
    estimated_hours: 12,
  });

  const load = async () => {
    setLoading(true);
    try {
      const [delRes, devRes] = await Promise.all([
        api.get('/api/delegated'),
        api.get('/api/team/options?sector=production'),
      ]);
      setClients(delRes.clients || []);
      setContracts(delRes.contracts || []);
      setDevs(devRes.users || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openHistory = async (client: DelegatedClient) => {
    setSelected(client);
    const res = await api.get(`/api/delegated/${client.id}/history`);
    setHistoryData({
      interactions: res.interactions || [],
      contracts: res.contracts || [],
      projects: res.projects || [],
    });
  };

  const updateContractStatus = async (contractId: number, status: 'fechado' | 'perdido') => {
    try {
      await api.patch(`/api/delegated/contracts/${contractId}/status`, { status });
      setToast({
        msg: status === 'fechado' ? 'Venda marcada como fechada!' : 'Negociação marcada como perdida.',
        type: 'success',
      });
      await load();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const openCreateProject = (client: DelegatedClient) => {
    setProjectClient(client);
    setProjForm({
      name: client.service_type || `Projeto ${client.company_name}`,
      briefing: client.delegation_note || '',
      scope: '',
      responsible_id: devs[0]?.id ? String(devs[0].id) : '',
      due_date: '',
      priority: 'media',
      complexity: 'media',
      estimated_hours: 12,
    });
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectClient) return;
    try {
      await api.post('/api/projects', {
        client_id: projectClient.id,
        client_name: projectClient.company_name,
        client_contact: `${projectClient.contact_name} · ${projectClient.phone || projectClient.email}`,
        name: projForm.name,
        briefing: projForm.briefing,
        scope: projForm.scope,
        responsible_id: projForm.responsible_id ? Number(projForm.responsible_id) : null,
        due_date: projForm.due_date || null,
        priority: projForm.priority,
        complexity: projForm.complexity,
        estimated_hours: Number(projForm.estimated_hours) || 8,
      });
      setProjectClient(null);
      setToast({ msg: 'Projeto criado e enviado para a Produção!', type: 'success' });
      await load();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-indigo-600" /> Clientes delegados a mim
            </h3>
            <p className="text-xs text-slate-500">
              Quem indicou, quem está negociando, quem fechou e qual projeto pertence ao cliente.
            </p>
          </div>
          <Badge variant="indigo">{clients.length} clientes</Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50/80 text-xs text-slate-500 uppercase tracking-wide border-b border-slate-100">
              <tr>
                <th className="px-5 py-3 font-semibold">Cliente</th>
                <th className="px-4 py-3 font-semibold">Indicado por</th>
                <th className="px-4 py-3 font-semibold">Negociação / Fechamento</th>
                <th className="px-4 py-3 font-semibold">Projetos</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">Carregando clientes...</td></tr>
              ) : clients.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60 transition">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-900">{c.company_name}</p>
                    <p className="text-xs text-slate-500">{c.contact_name} · {c.service_type || '—'}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <div className="flex items-center gap-2">
                      <Avatar name={c.referred_by_name || 'Marketing'} size="xs" color="#0EA5E9" />
                      <span className="font-medium text-slate-700">{c.referred_by_name || '—'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    <div>Negoc.: <span className="font-medium text-slate-800">{c.negotiated_by_name || '—'}</span></div>
                    <div>Fechou: <span className="font-medium text-emerald-700">{c.closed_by_name || 'Em aberto'}</span></div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    {(c.projects || []).length > 0 ? (
                      <div className="space-y-1">
                        {c.projects!.map((p) => (
                          <button
                            key={p.id}
                            onClick={() => onNavigate('production')}
                            className="flex items-center gap-1.5 text-indigo-600 hover:underline font-medium"
                          >
                            <Kanban className="w-3 h-3" /> {p.name} ({PROJECT_STATUS_LABELS[p.status]})
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400">Sem projeto ainda</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={c.status === 'ativo' ? 'emerald' : c.status === 'perdido' ? 'rose' : 'indigo'}>
                      {c.status === 'ativo' ? 'Fechado' : c.status === 'perdido' ? 'Perdido' : 'Em negociação'}
                    </Badge>
                    {Number(c.closed_value) > 0 && (
                      <p className="text-[11px] font-semibold text-emerald-700 mt-1">{formatCurrency(c.closed_value)}</p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => openHistory(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <History className="w-3.5 h-3.5" /> Histórico
                      </button>
                      <button
                        onClick={() => openCreateProject(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" /> Criar projeto
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Propostas e Contratos */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Propostas e contratos</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50/80 text-xs text-slate-500 uppercase border-b border-slate-100">
              <tr>
                <th className="px-5 py-3">Título</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Valor</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Decisão</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {contracts.map((ct) => (
                <tr key={ct.id}>
                  <td className="px-5 py-3 font-semibold text-slate-900">{ct.title}</td>
                  <td className="px-4 py-3 text-slate-600">{ct.client_company || '—'}</td>
                  <td className="px-4 py-3 font-bold text-slate-900">{formatCurrency(ct.value)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={ct.status === 'fechado' ? 'emerald' : ct.status === 'perdido' ? 'rose' : 'indigo'}>
                      {ct.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-right">
                    {ct.status !== 'fechado' && ct.status !== 'perdido' && (
                      <div className="inline-flex gap-1.5">
                        <button onClick={() => updateContractStatus(ct.id, 'fechado')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Fechar
                        </button>
                        <button onClick={() => updateContractStatus(ct.id, 'perdido')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold">
                          <XCircle className="w-3.5 h-3.5" /> Perder
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Histórico Completo Modal */}
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={`Histórico — ${selected?.company_name || ''}`} size="lg">
        {historyData && (
          <div className="space-y-4">
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto kanban-scroll">
              {historyData.interactions.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma interação registrada.</p>
              ) : (
                historyData.interactions.map((i) => (
                  <div key={i.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-800">{i.user_name || 'Sistema'}</span>
                      <span className="text-slate-400">{formatDateTime(i.created_at)}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{i.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Criar Projeto na Produção Modal */}
      <Modal
        open={Boolean(projectClient)}
        onClose={() => setProjectClient(null)}
        title={`Enviar para Produção — ${projectClient?.company_name || ''}`}
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nome do projeto *</label>
            <input required value={projForm.name} onChange={(e) => setProjForm({ ...projForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Responsável (Produção)</label>
              <select value={projForm.responsible_id} onChange={(e) => setProjForm({ ...projForm, responsible_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                <option value="">Atribuir depois</option>
                {devs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Prazo de entrega</label>
              <input type="date" value={projForm.due_date} onChange={(e) => setProjForm({ ...projForm, due_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Prioridade</label>
              <select value={projForm.priority} onChange={(e) => setProjForm({ ...projForm, priority: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Complexidade</label>
              <select value={projForm.complexity} onChange={(e) => setProjForm({ ...projForm, complexity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                <option value="simples">Simples</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Esforço estimado (h)</label>
              <input type="number" min={1} value={projForm.estimated_hours} onChange={(e) => setProjForm({ ...projForm, estimated_hours: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Briefing</label>
            <textarea rows={2} value={projForm.briefing} onChange={(e) => setProjForm({ ...projForm, briefing: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Escopo</label>
            <textarea rows={2} value={projForm.scope} onChange={(e) => setProjForm({ ...projForm, scope: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setProjectClient(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm">Cancelar</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">Enviar para Produção</button>
          </div>
        </form>
      </Modal>

      <Toast message={toast?.msg || null} type={toast?.type} onClose={() => setToast(null)} />
    </div>
  );
}
