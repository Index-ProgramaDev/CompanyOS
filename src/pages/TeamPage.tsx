import React, { useEffect, useState } from 'react';
import { Plus, Edit2, Power, Shield, KeyRound } from 'lucide-react';
import { api } from '../lib/api';
import { Sector, User } from '../types';
import { Avatar, Badge, Card, Modal, Toast } from '../components/UI';
import { SECTOR_LABELS } from '../lib/utils';

const EMPTY_FORM = {
  id: 0,
  name: '',
  email: '',
  password: '',
  sector: 'marketing' as Sector,
  role_title: '',
  status: 'active' as 'active' | 'inactive',
  weekly_capacity_hours: 36,
  indicators: 'own' as 'all' | 'own' | 'none',
  create_own_lead: true,
};

export function TeamPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await api.get('/api/team');
      setUsers(data.users);
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (u: User) => {
    setForm({
      id: u.id,
      name: u.name,
      email: u.email,
      password: '',
      sector: u.sector,
      role_title: u.role_title || '',
      status: u.status,
      weekly_capacity_hours: u.weekly_capacity_hours || 36,
      indicators: u.permissions?.indicators || 'own',
      create_own_lead: u.permissions?.create_own_lead !== false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: any = {
        name: form.name,
        email: form.email,
        sector: form.sector,
        role_title: form.role_title,
        status: form.status,
        weekly_capacity_hours: Number(form.weekly_capacity_hours) || 36,
        permissions: {
          indicators: form.sector === 'admin' ? 'all' : form.indicators,
          create_own_lead: form.create_own_lead,
        },
      };
      if (form.password.trim()) payload.password = form.password.trim();

      if (form.id) {
        await api.put(`/api/team/${form.id}`, payload);
        setToast({ msg: 'Conta atualizada com sucesso.', type: 'success' });
      } else {
        await api.post('/api/team', payload);
        setToast({ msg: 'Conta criada com sucesso.', type: 'success' });
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (u: User) => {
    const next = u.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/api/team/${u.id}/status`, { status: next });
      setToast({
        msg: next === 'active' ? `${u.name} reativado.` : `${u.name} desativado.`,
        type: 'success',
      });
      loadUsers();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">
            Crie contas manualmente e controle exatamente o setor, permissões e status de cada membro.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova conta
        </button>
      </div>

      {/* Permissions Matrix Summary */}
      <Card className="p-5 overflow-x-auto">
        <div className="flex items-center gap-2 mb-3">
          <Shield className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-semibold text-slate-900">Matriz de permissões aplicada no backend</h3>
        </div>
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 text-slate-500">
              <th className="py-2 pr-4 font-semibold">Funcionalidade</th>
              <th className="py-2 px-3 font-semibold text-center">Admin</th>
              <th className="py-2 px-3 font-semibold text-center">Marketing</th>
              <th className="py-2 px-3 font-semibold text-center">Produção</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {[
              ['Dashboard geral', 'Sim', 'Não', 'Não'],
              ['Comercial / CRM', 'Sim', 'Sim (próprios)', 'Não'],
              ['Importar planilhas CSV/XLSX', 'Sim', 'Não', 'Não'],
              ['Cadastrar leads próprios', 'Sim', 'Sim', 'Não'],
              ['Delegar clientes', 'Sim', 'Encaminha p/ Admin', 'Não'],
              ['Produção / Ver projetos', 'Todos', 'Não', 'Atribuídos'],
              ['Gerenciar equipe', 'Sim', 'Não', 'Não'],
              ['Indicadores', 'Todos', 'Próprios (opcional)', 'Próprios (opcional)'],
              ['Monitoramento', 'Todos', 'Não', 'Não'],
            ].map(([feat, a, m, p]) => (
              <tr key={feat}>
                <td className="py-2 pr-4 font-medium">{feat}</td>
                <td className="py-2 px-3 text-center"><Badge variant="emerald">{a}</Badge></td>
                <td className="py-2 px-3 text-center"><Badge variant={m === 'Não' ? 'slate' : 'sky'}>{m}</Badge></td>
                <td className="py-2 px-3 text-center"><Badge variant={p === 'Não' ? 'slate' : 'violet'}>{p}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Users Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50/80 border-b border-slate-100 text-xs text-slate-500 uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Membro</th>
                <th className="px-5 py-3.5 font-semibold">Setor</th>
                <th className="px-5 py-3.5 font-semibold">Capacidade</th>
                <th className="px-5 py-3.5 font-semibold">Indicadores</th>
                <th className="px-5 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">Carregando equipe...</td></tr>
              ) : users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/60 transition">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} color={u.avatar_color} size="sm" />
                      <div>
                        <p className="font-semibold text-slate-900">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge variant={u.sector === 'admin' ? 'indigo' : u.sector === 'marketing' ? 'sky' : 'violet'}>
                      {SECTOR_LABELS[u.sector]}
                    </Badge>
                    <p className="text-[11px] text-slate-400 mt-0.5">{u.role_title}</p>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 text-xs font-medium">
                    {u.weekly_capacity_hours}h / semana
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge variant={u.permissions?.indicators === 'none' ? 'slate' : 'emerald'}>
                      {u.permissions?.indicators === 'all' ? 'Todos' : u.permissions?.indicators === 'own' ? 'Próprios' : 'Desativado'}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge variant={u.status === 'active' ? 'emerald' : 'rose'}>
                      {u.status === 'active' ? 'Ativa' : 'Desativada'}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => openEdit(u)}
                        className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition"
                        title="Editar conta e permissões"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {u.sector !== 'admin' && (
                        <button
                          onClick={() => toggleStatus(u)}
                          className={`p-2 rounded-lg transition ${
                            u.status === 'active'
                              ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
                              : 'text-emerald-600 hover:bg-emerald-50'
                          }`}
                          title={u.status === 'active' ? 'Desativar conta' : 'Ativar conta'}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal Criar/Editar Conta */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Editar conta e permissões' : 'Criar nova conta privada'}
        subtitle="Não há cadastro público. Defina setor, senha inicial e permissões."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nome completo</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500/30 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail corporativo</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500/30 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <KeyRound className="w-3.5 h-3.5" />
                {form.id ? 'Nova senha (deixe em branco p/ manter)' : 'Senha inicial'}
              </label>
              <input
                type="password"
                required={!form.id}
                minLength={form.id && !form.password ? 0 : 6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={form.id ? 'Manter senha atual' : 'Mínimo 6 caracteres'}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500/30 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cargo / Função</label>
              <input
                value={form.role_title}
                onChange={(e) => setForm({ ...form, role_title: e.target.value })}
                placeholder="Ex.: Desenvolvedor Front-End"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500/30 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Setor</label>
              <select
                value={form.sector}
                onChange={(e) => setForm({ ...form, sector: e.target.value as Sector })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:ring-2 focus:ring-indigo-500/30 focus:outline-none"
              >
                <option value="marketing">Marketing</option>
                <option value="production">Produção</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Capacidade (h/semana)</label>
              <input
                type="number"
                min={4}
                max={60}
                value={form.weekly_capacity_hours}
                onChange={(e) => setForm({ ...form, weekly_capacity_hours: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500/30 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status da conta</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:ring-2 focus:ring-indigo-500/30 focus:outline-none"
              >
                <option value="active">Ativa</option>
                <option value="inactive">Desativada</option>
              </select>
            </div>
          </div>

          {form.sector !== 'admin' && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <p className="text-xs font-semibold text-slate-700">Permissões adicionais</p>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.indicators === 'own'}
                    onChange={(e) => setForm({ ...form, indicators: e.target.checked ? 'own' : 'none' })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Ver próprios indicadores
                </label>
                {form.sector === 'marketing' && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.create_own_lead}
                      onChange={(e) => setForm({ ...form, create_own_lead: e.target.checked })}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Cadastrar leads próprios
                  </label>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Salvando...' : form.id ? 'Salvar alterações' : 'Criar conta'}
            </button>
          </div>
        </form>
      </Modal>

      <Toast message={toast?.msg || null} type={toast?.type} onClose={() => setToast(null)} />
    </div>
  );
}
