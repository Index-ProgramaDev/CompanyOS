import React, { useEffect, useState } from 'react';
import {
  Plus,
  Upload,
  Search,
  Send,
  LayoutGrid,
  List,
  Phone,
  Mail,
  Globe,
  Calendar,
  MessageSquare,
  FileText,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Contract, Lead, LeadInteraction, LeadStage, User } from '../types';
import { Avatar, Badge, Card, EmptyState, Modal, Toast } from '../components/UI';
import { formatCurrency, formatDateTime, INTEREST_LABELS, STAGE_LABELS } from '../lib/utils';

const PIPELINE_STAGES: LeadStage[] = [
  'novo',
  'em_abordagem',
  'interessado',
  'reuniao_agendada',
  'encaminhado',
];

const EMPTY_LEAD = {
  id: 0,
  company_name: '',
  contact_name: '',
  phone: '',
  email: '',
  current_website: '',
  service_type: '',
  interest_level: 'medio',
  stage: 'novo' as LeadStage,
  meeting_date: '',
  next_action: '',
  notes: '',
  estimated_value: 0,
  owner_id: '',
};

export function CrmPage() {
  const { user } = useAuth();
  const isAdmin = user?.sector === 'admin';

  const [leads, setLeads] = useState<Lead[]>([]);
  const [mktUsers, setMktUsers] = useState<Partial<User>[]>([]);
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Create/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_LEAD);
  const [saving, setSaving] = useState(false);

  // Import Modal (Admin)
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [assignMode, setAssignMode] = useState<'round_robin' | 'specific' | 'none'>('round_robin');
  const [specificOwner, setSpecificOwner] = useState('');
  const [importing, setImporting] = useState(false);

  // Detail Modal
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [interactions, setInteractions] = useState<LeadInteraction[]>([]);
  const [leadContracts, setLeadContracts] = useState<Contract[]>([]);
  const [newInteraction, setNewInteraction] = useState({ type: 'nota', content: '' });
  const [forwardNote, setForwardNote] = useState('');
  const [forwardOpen, setForwardOpen] = useState(false);
  const [contractForm, setContractForm] = useState({ title: '', value: '', status: 'proposta', notes: '' });
  const [showContractBox, setShowContractBox] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (isAdmin && ownerFilter) qs.set('owner_id', ownerFilter);
      const [leadsRes, usersRes] = await Promise.all([
        api.get(`/api/leads?${qs.toString()}`),
        isAdmin ? api.get('/api/team/options?sector=marketing') : Promise.resolve({ users: [] }),
      ]);
      setLeads(leadsRes.leads || []);
      setMktUsers(usersRes.users || []);
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [ownerFilter]);

  const openDetail = async (lead: Lead) => {
    setDetailLead(lead);
    setShowContractBox(false);
    setForwardOpen(false);
    setForwardNote('');
    setContractForm({ title: `Proposta — ${lead.service_type || lead.company_name}`, value: String(lead.estimated_value || ''), status: 'proposta', notes: '' });
    try {
      const res = await api.get(`/api/leads/${lead.id}`);
      setDetailLead(res.lead);
      setInteractions(res.interactions || []);
      setLeadContracts(res.contracts || []);
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const openCreate = () => {
    setForm({ ...EMPTY_LEAD, owner_id: isAdmin ? '' : String(user?.id || '') });
    setFormOpen(true);
  };

  const openEdit = (lead: Lead) => {
    setForm({
      id: lead.id,
      company_name: lead.company_name,
      contact_name: lead.contact_name,
      phone: lead.phone || '',
      email: lead.email || '',
      current_website: lead.current_website || '',
      service_type: lead.service_type || '',
      interest_level: lead.interest_level,
      stage: lead.stage,
      meeting_date: lead.meeting_date ? lead.meeting_date.replace(' ', 'T').slice(0, 16) : '',
      next_action: lead.next_action || '',
      notes: lead.notes || '',
      estimated_value: lead.estimated_value || 0,
      owner_id: lead.owner_id ? String(lead.owner_id) : '',
    });
    setFormOpen(true);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        meeting_date: form.meeting_date ? form.meeting_date.replace('T', ' ') : null,
        estimated_value: Number(form.estimated_value) || 0,
        owner_id: isAdmin && form.owner_id ? Number(form.owner_id) : undefined,
      };
      if (form.id) {
        await api.put(`/api/leads/${form.id}`, payload);
        setToast({ msg: 'Lead atualizado.', type: 'success' });
      } else {
        await api.post('/api/leads', payload);
        setToast({ msg: 'Lead cadastrado.', type: 'success' });
      }
      setFormOpen(false);
      await loadData();
      if (detailLead && detailLead.id === form.id) {
        const res = await api.get(`/api/leads/${form.id}`);
        setDetailLead(res.lead);
      }
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleStageChange = async (leadId: number, stage: LeadStage) => {
    try {
      await api.patch(`/api/leads/${leadId}/stage`, { stage });
      await loadData();
      if (detailLead?.id === leadId) {
        const res = await api.get(`/api/leads/${leadId}`);
        setDetailLead(res.lead);
        setInteractions(res.interactions || []);
      }
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      fd.append('assign_mode', assignMode);
      if (assignMode === 'specific' && specificOwner) {
        fd.append('target_owner_ids', JSON.stringify([Number(specificOwner)]));
      }
      const res = await api.post('/api/leads/import', fd);
      setToast({ msg: `${res.imported} leads importados com sucesso!`, type: 'success' });
      setImportOpen(false);
      setImportFile(null);
      loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    } finally {
      setImporting(false);
    }
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailLead || !newInteraction.content.trim()) return;
    try {
      const res = await api.post(`/api/leads/${detailLead.id}/interactions`, newInteraction);
      setInteractions([res.interaction, ...interactions]);
      setNewInteraction({ type: 'nota', content: '' });
      setToast({ msg: 'Interação registrada.', type: 'success' });
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleForwardLead = async () => {
    if (!detailLead) return;
    try {
      await api.post(`/api/leads/${detailLead.id}/forward`, { note: forwardNote });
      setForwardOpen(false);
      setForwardNote('');
      setToast({ msg: 'Cliente encaminhado para a lista de Clientes delegados!', type: 'success' });
      await loadData();
      const res = await api.get(`/api/leads/${detailLead.id}`);
      setDetailLead(res.lead);
      setInteractions(res.interactions || []);
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailLead) return;
    try {
      await api.post('/api/delegated/contracts', {
        lead_id: detailLead.id,
        title: contractForm.title,
        value: Number(contractForm.value) || 0,
        status: contractForm.status,
        notes: contractForm.notes,
      });
      setShowContractBox(false);
      setToast({ msg: 'Proposta/contrato registrado!', type: 'success' });
      await loadData();
      const res = await api.get(`/api/leads/${detailLead.id}`);
      setDetailLead(res.lead);
      setInteractions(res.interactions || []);
      setLeadContracts(res.contracts || []);
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleDeleteLead = async (leadId: number) => {
    if (!window.confirm('Tem certeza que deseja excluir este lead?')) return;
    try {
      await api.delete(`/api/leads/${leadId}`);
      setDetailLead(null);
      setToast({ msg: 'Lead removido.', type: 'success' });
      loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const filteredLeads = leads.filter((l) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.company_name.toLowerCase().includes(q) ||
      l.contact_name.toLowerCase().includes(q) ||
      (l.service_type || '').toLowerCase().includes(q)
    );
  });

  const interestVariant = (lvl: string) =>
    lvl === 'muito_alto' ? 'rose' : lvl === 'alto' ? 'amber' : lvl === 'medio' ? 'sky' : 'slate';

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar empresa, contato ou serviço..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500/25 focus:outline-none"
            />
          </div>

          {isAdmin && (
            <select
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm text-slate-700 focus:outline-none"
            >
              <option value="">Todos os responsáveis</option>
              <option value="unassigned">Sem responsável</option>
              {mktUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          )}

          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-0.5">
            <button
              onClick={() => setView('kanban')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${view === 'kanban' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Pipeline
            </button>
            <button
              onClick={() => setView('table')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${view === 'table' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}
            >
              <List className="w-3.5 h-3.5" /> Lista
            </button>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto">
          {isAdmin && (
            <button
              onClick={() => setImportOpen(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition"
            >
              <Upload className="w-4 h-4" /> Importar CSV/XLSX
            </button>
          )}
          <button
            onClick={openCreate}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition"
          >
            <Plus className="w-4 h-4" /> Novo lead
          </button>
        </div>
      </div>

      {/* Kanban Pipeline */}
      {view === 'kanban' ? (
        <div className="flex gap-3 sm:gap-4 overflow-x-auto kanban-scroll pb-4 snap-x snap-mandatory -mx-3 px-3 sm:mx-0 sm:px-0">
          {PIPELINE_STAGES.map((stage) => {
            const colLeads = filteredLeads.filter((l) => l.stage === stage);
            return (
              <div key={stage} className="w-[84vw] sm:w-[295px] max-w-[320px] shrink-0 snap-start flex flex-col">
                <div className="flex items-center justify-between px-3 py-2.5 mb-2.5 rounded-xl bg-white border border-slate-200/80">
                  <span className="text-xs font-semibold text-slate-800">{STAGE_LABELS[stage]}</span>
                  <Badge variant={stage === 'encaminhado' ? 'indigo' : 'slate'}>{colLeads.length}</Badge>
                </div>

                <div className="space-y-2.5 min-h-[200px]">
                  {colLeads.map((lead) => (
                    <div
                      key={lead.id}
                      onClick={() => openDetail(lead)}
                      className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-card hover:border-indigo-300 hover:shadow-soft cursor-pointer transition space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{lead.company_name}</p>
                          <p className="text-xs text-slate-500 truncate">{lead.contact_name}</p>
                        </div>
                        <Badge variant={interestVariant(lead.interest_level)}>
                          {INTEREST_LABELS[lead.interest_level]}
                        </Badge>
                      </div>

                      {lead.service_type && (
                        <p className="text-xs text-slate-600 line-clamp-1">{lead.service_type}</p>
                      )}

                      {lead.meeting_date && (
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-600 bg-indigo-50/70 px-2 py-1 rounded-lg">
                          <Calendar className="w-3 h-3" /> Reunião: {formatDateTime(lead.meeting_date)}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {lead.owner_name ? (
                            <>
                              <Avatar name={lead.owner_name} color={lead.owner_color} size="xs" />
                              <span className="truncate">{lead.owner_name.split(' ')[0]}</span>
                            </>
                          ) : (
                            <span className="text-amber-600 font-medium">Sem dono</span>
                          )}
                        </div>
                        <span className="font-semibold text-slate-700">{formatCurrency(lead.estimated_value)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            {filteredLeads.length === 0 && !loading ? (
              <EmptyState
                icon={<Search className="w-5 h-5" />}
                title="Nenhum lead encontrado"
                description="Cadastre um novo lead ou ajuste os filtros de busca."
              />
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-xs text-slate-500 uppercase tracking-wide">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Empresa / Contato</th>
                    <th className="px-4 py-3 font-semibold">Serviço</th>
                    <th className="px-4 py-3 font-semibold">Etapa</th>
                    <th className="px-4 py-3 font-semibold">Interesse</th>
                    <th className="px-4 py-3 font-semibold">Valor est.</th>
                    <th className="px-4 py-3 font-semibold">Responsável</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLeads.map((l) => (
                    <tr
                      key={l.id}
                      onClick={() => openDetail(l)}
                      className="hover:bg-slate-50 cursor-pointer transition"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{l.company_name}</p>
                        <p className="text-xs text-slate-500">{l.contact_name}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{l.service_type || '—'}</td>
                      <td className="px-4 py-3.5">
                        <Badge variant={l.stage === 'fechado' ? 'emerald' : l.stage === 'encaminhado' ? 'indigo' : l.stage === 'perdido' ? 'rose' : 'sky'}>
                          {STAGE_LABELS[l.stage]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={interestVariant(l.interest_level)}>{INTEREST_LABELS[l.interest_level]}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-slate-800">{formatCurrency(l.estimated_value)}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{l.owner_name || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      )}

      {/* Modal Criar / Editar Lead */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={form.id ? 'Editar lead' : 'Cadastrar novo lead'}
      >
        <form onSubmit={handleSaveLead} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da empresa *</label>
              <input required value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nome do contato *</label>
              <input required value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Telefone / WhatsApp</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Site atual</label>
              <input value={form.current_website} onChange={(e) => setForm({ ...form, current_website: e.target.value })} placeholder="https://..." className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Serviço desejado</label>
              <input value={form.service_type} onChange={(e) => setForm({ ...form, service_type: e.target.value })} placeholder="Ex.: Site institucional" className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nível de interesse</label>
              <select value={form.interest_level} onChange={(e) => setForm({ ...form, interest_level: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                <option value="baixo">Baixo</option>
                <option value="medio">Médio</option>
                <option value="alto">Alto</option>
                <option value="muito_alto">Muito alto</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Valor estimado (R$)</label>
              <input type="number" min={0} value={form.estimated_value} onChange={(e) => setForm({ ...form, estimated_value: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Data de reunião</label>
              <input type="datetime-local" value={form.meeting_date} onChange={(e) => setForm({ ...form, meeting_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Próxima ação</label>
              <input value={form.next_action} onChange={(e) => setForm({ ...form, next_action: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
          </div>

          {isAdmin && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Responsável (Marketing)</label>
                <select value={form.owner_id} onChange={(e) => setForm({ ...form, owner_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                  <option value="">Eu (Admin)</option>
                  {mktUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Etapa</label>
                <select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as LeadStage })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                  {Object.entries(STAGE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Observações</label>
            <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm">Cancelar</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">
              {saving ? 'Salvando...' : 'Salvar lead'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Importação CSV/XLSX (Admin) */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importar leads via CSV ou XLSX"
        subtitle="Colunas reconhecidas automaticamente: Empresa, Contato, Telefone, E-mail, Site, Serviço, Interesse, Valor, Observações."
        size="md"
      >
        <form onSubmit={handleImport} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Arquivo (.csv, .xlsx, .xls)</label>
            <input
              type="file"
              required
              accept=".csv,.xlsx,.xls"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Distribuição automática</label>
            <select value={assignMode} onChange={(e) => setAssignMode(e.target.value as any)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
              <option value="round_robin">Distribuir igualmente entre membros do Marketing</option>
              <option value="specific">Atribuir todos para um membro específico</option>
              <option value="none">Deixar sem responsável para distribuir depois</option>
            </select>
          </div>

          {assignMode === 'specific' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Membro do Marketing</label>
              <select required value={specificOwner} onChange={(e) => setSpecificOwner(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                <option value="">Selecione...</option>
                {mktUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setImportOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm">Cancelar</button>
            <button type="submit" disabled={importing} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">
              {importing ? 'Importando...' : 'Importar planilha'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detalhes do Lead */}
      <Modal
        open={Boolean(detailLead)}
        onClose={() => setDetailLead(null)}
        title={detailLead?.company_name || ''}
        subtitle={detailLead ? `${detailLead.contact_name} · ${detailLead.service_type || 'Serviço não informado'}` : ''}
        size="xl"
      >
        {detailLead && (
          <div className="space-y-6">
            {/* Top actions & stage */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-500">Etapa:</span>
                <select
                  value={detailLead.stage}
                  onChange={(e) => handleStageChange(detailLead.id, e.target.value as LeadStage)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                >
                  {(isAdmin ? Object.keys(STAGE_LABELS) : PIPELINE_STAGES).map((s) => (
                    <option key={s} value={s}>{STAGE_LABELS[s]}</option>
                  ))}
                </select>
                <Badge variant={interestVariant(detailLead.interest_level)}>{INTEREST_LABELS[detailLead.interest_level]}</Badge>
                <span className="text-xs font-bold text-slate-900 ml-2">{formatCurrency(detailLead.estimated_value)}</span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setForwardOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" /> {isAdmin ? 'Assumir / Delegar' : 'Encaminhar ao Admin'}
                </button>
                {isAdmin && (
                  <button
                    onClick={() => setShowContractBox((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <FileText className="w-3.5 h-3.5" /> Proposta / Contrato
                  </button>
                )}
                <button onClick={() => openEdit(detailLead)} className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700">
                  Editar
                </button>
                {isAdmin && (
                  <button onClick={() => handleDeleteLead(detailLead.id)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50" title="Excluir lead">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {forwardOpen && (
              <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                <p className="text-xs font-semibold text-indigo-900">
                  Encaminhar cliente para "Clientes delegados a mim" com todo o histórico de abordagem
                </p>
                <textarea
                  rows={2}
                  value={forwardNote}
                  onChange={(e) => setForwardNote(e.target.value)}
                  placeholder="Explique o contexto da negociação, dor do cliente e próximos passos..."
                  className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button onClick={() => setForwardOpen(false)} className="px-3 py-1.5 text-xs text-slate-600">Cancelar</button>
                  <button onClick={handleForwardLead} className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1">
                    Confirmar encaminhamento <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {showContractBox && isAdmin && (
              <form onSubmit={handleCreateContract} className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                <p className="text-xs font-semibold text-emerald-900">Registrar proposta ou contrato</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input required placeholder="Título" value={contractForm.title} onChange={(e) => setContractForm({ ...contractForm, title: e.target.value })} className="px-3 py-2 rounded-lg border border-emerald-200 bg-white text-xs" />
                  <input required type="number" min={0} placeholder="Valor (R$)" value={contractForm.value} onChange={(e) => setContractForm({ ...contractForm, value: e.target.value })} className="px-3 py-2 rounded-lg border border-emerald-200 bg-white text-xs" />
                  <select value={contractForm.status} onChange={(e) => setContractForm({ ...contractForm, status: e.target.value })} className="px-3 py-2 rounded-lg border border-emerald-200 bg-white text-xs">
                    <option value="proposta">Proposta</option>
                    <option value="enviado">Enviado</option>
                    <option value="fechado">Venda Fechada</option>
                    <option value="perdido">Venda Perdida</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowContractBox(false)} className="px-3 py-1.5 text-xs text-slate-600">Cancelar</button>
                  <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Salvar registro</button>
                </div>
              </form>
            )}

            {/* Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-100 flex items-center gap-2">
                <Phone className="w-4 h-4 text-slate-400" />
                <span>{detailLead.phone || 'Sem telefone'}</span>
              </div>
              <div className="p-3 rounded-xl border border-slate-100 flex items-center gap-2 truncate">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">{detailLead.email || 'Sem e-mail'}</span>
              </div>
              <div className="p-3 rounded-xl border border-slate-100 flex items-center gap-2 truncate">
                <Globe className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">{detailLead.current_website || 'Sem site atual'}</span>
              </div>
            </div>

            {leadContracts.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Propostas e contratos</h4>
                {leadContracts.map((ct) => (
                  <div key={ct.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{ct.title}</p>
                      <p className="text-slate-500">{formatCurrency(ct.value)}</p>
                    </div>
                    <Badge variant={ct.status === 'fechado' ? 'emerald' : ct.status === 'perdido' ? 'rose' : 'indigo'}>
                      {ct.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            {/* Interactions */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" /> Histórico de abordagem ({interactions.length})
              </h4>

              <form onSubmit={handleAddInteraction} className="flex gap-2">
                <select value={newInteraction.type} onChange={(e) => setNewInteraction({ ...newInteraction, type: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white">
                  <option value="nota">Nota</option>
                  <option value="ligacao">Ligação</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">E-mail</option>
                  <option value="reuniao">Reunião</option>
                </select>
                <input
                  value={newInteraction.content}
                  onChange={(e) => setNewInteraction({ ...newInteraction, content: e.target.value })}
                  placeholder="Registrar nova interação ou atualização..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold">
                  Adicionar
                </button>
              </form>

              <div className="space-y-2.5 max-h-[260px] overflow-y-auto kanban-scroll pr-1">
                {interactions.map((item) => (
                  <div key={item.id} className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <Avatar name={item.user_name || 'Sistema'} color={item.user_color || '#64748B'} size="xs" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">{item.user_name || 'Sistema'}</span>
                        <span className="text-[10px] text-slate-400">{formatDateTime(item.created_at)}</span>
                      </div>
                      <p className="text-slate-600 mt-0.5 leading-relaxed">{item.content}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Toast message={toast?.msg || null} type={toast?.type} onClose={() => setToast(null)} />
    </div>
  );
}
