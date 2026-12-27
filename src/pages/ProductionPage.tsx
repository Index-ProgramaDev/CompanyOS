import React, { useEffect, useState } from 'react';
import {
  Plus,
  LayoutGrid,
  List,
  Gauge,
  Calendar,
  Paperclip,
  MessageSquare,
  CheckSquare,
  Square,
  Download,
  Trash2,
  Upload,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Project, ProjectComment, ProjectFile, ProjectStatus, ProjectTask, User, WorkloadItem } from '../types';
import { Avatar, Badge, Card, Modal, Toast } from '../components/UI';
import {
  COMPLEXITY_LABELS,
  formatBytes,
  formatDate,
  formatDateTime,
  isOverdue,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
} from '../lib/utils';

const PROJECT_STAGES: ProjectStatus[] = ['fila', 'desenvolvimento', 'revisao', 'concluido'];

export function ProductionPage() {
  const { user } = useAuth();
  const isAdmin = user?.sector === 'admin';

  const [tab, setTab] = useState<'kanban' | 'list' | 'workload'>('kanban');
  const [projects, setProjects] = useState<Project[]>([]);
  const [workload, setWorkload] = useState<WorkloadItem[]>([]);
  const [devs, setDevs] = useState<Partial<User>[]>([]);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Create Project Modal (Admin)
  const [createOpen, setCreateOpen] = useState(false);
  const [newProj, setNewProj] = useState({
    client_name: '',
    client_contact: '',
    name: '',
    briefing: '',
    scope: '',
    responsible_id: '',
    start_date: new Date().toISOString().slice(0, 10),
    due_date: '',
    priority: 'media',
    complexity: 'media',
    estimated_hours: 12,
  });

  // Detail Modal
  const [detail, setDetail] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [comments, setComments] = useState<ProjectComment[]>([]);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [newTask, setNewTask] = useState('');
  const [newComment, setNewComment] = useState('');

  const loadData = async () => {
    try {
      const [projRes, workRes, devRes] = await Promise.all([
        api.get('/api/projects'),
        isAdmin ? api.get('/api/projects/workload') : Promise.resolve({ workload: [] }),
        isAdmin ? api.get('/api/team/options?sector=production') : Promise.resolve({ users: [] }),
      ]);
      setProjects(projRes.projects || []);
      setWorkload(workRes.workload || []);
      setDevs(devRes.users || []);
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openDetail = async (project: Project) => {
    setDetail(project);
    try {
      const res = await api.get(`/api/projects/${project.id}`);
      setDetail(res.project);
      setTasks(res.tasks || []);
      setComments(res.comments || []);
      setFiles(res.files || []);
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/projects', {
        ...newProj,
        responsible_id: newProj.responsible_id ? Number(newProj.responsible_id) : null,
        estimated_hours: Number(newProj.estimated_hours) || 8,
      });
      setCreateOpen(false);
      setNewProj({
        client_name: '', client_contact: '', name: '', briefing: '', scope: '',
        responsible_id: '', start_date: new Date().toISOString().slice(0, 10), due_date: '',
        priority: 'media', complexity: 'media', estimated_hours: 12,
      });
      setToast({ msg: 'Projeto criado com sucesso!', type: 'success' });
      loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleUpdateStatus = async (projectId: number, status: ProjectStatus) => {
    try {
      const res = await api.patch(`/api/projects/${projectId}/status`, { status });
      if (detail?.id === projectId) setDetail(res.project);
      await loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleReassign = async (projectId: number, responsibleId: string) => {
    try {
      const res = await api.put(`/api/projects/${projectId}`, {
        responsible_id: responsibleId ? Number(responsibleId) : null,
      });
      if (detail?.id === projectId) setDetail(res.project);
      setToast({ msg: 'Responsável atualizado.', type: 'success' });
      await loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !newTask.trim()) return;
    try {
      const res = await api.post(`/api/projects/${detail.id}/tasks`, { title: newTask });
      setTasks([...tasks, res.task]);
      setDetail(res.project);
      setNewTask('');
      loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleToggleTask = async (task: ProjectTask) => {
    if (!detail) return;
    try {
      const res = await api.patch(`/api/projects/${detail.id}/tasks/${task.id}`, {
        is_completed: !task.is_completed,
      });
      setTasks(tasks.map((t) => (t.id === task.id ? res.task : t)));
      setDetail(res.project);
      loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !newComment.trim()) return;
    try {
      const res = await api.post(`/api/projects/${detail.id}/comments`, { content: newComment });
      setComments([res.comment, ...comments]);
      setNewComment('');
      loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!detail || !file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post(`/api/projects/${detail.id}/files`, fd);
      setFiles([res.file, ...files]);
      setToast({ msg: 'Arquivo anexado com sucesso!', type: 'success' });
      loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
    e.target.value = '';
  };

  const handleDeleteFile = async (fileId: number) => {
    if (!detail) return;
    try {
      await api.delete(`/api/projects/${detail.id}/files/${fileId}`);
      setFiles(files.filter((f) => f.id !== fileId));
      loadData();
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    }
  };

  const priorityVariant = (p: string) => (p === 'alta' ? 'rose' : p === 'media' ? 'amber' : 'slate');

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex rounded-xl bg-white border border-slate-200 p-0.5 w-full sm:w-auto overflow-x-auto">
          <button
            onClick={() => setTab('kanban')}
            className={`flex-1 sm:flex-none px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${tab === 'kanban' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Board
          </button>
          <button
            onClick={() => setTab('list')}
            className={`flex-1 sm:flex-none px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${tab === 'list' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}
          >
            <List className="w-3.5 h-3.5" /> Lista
          </button>
          {isAdmin && (
            <button
              onClick={() => setTab('workload')}
              className={`flex-1 sm:flex-none px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${tab === 'workload' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}
            >
              <Gauge className="w-3.5 h-3.5" /> Carga
            </button>
          )}
        </div>

        {isAdmin && (
          <button
            onClick={() => setCreateOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" /> Novo projeto
          </button>
        )}
      </div>

      {/* Kanban */}
      {tab === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {PROJECT_STAGES.map((stage) => {
            const col = projects.filter((p) => p.status === stage);
            return (
              <div key={stage} className="space-y-2.5">
                <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border border-slate-200/80">
                  <span className="text-xs font-semibold text-slate-800">{PROJECT_STATUS_LABELS[stage]}</span>
                  <Badge variant={stage === 'concluido' ? 'emerald' : 'slate'}>{col.length}</Badge>
                </div>

                {col.map((proj) => {
                  const late = isOverdue(proj.due_date, proj.status);
                  return (
                    <div
                      key={proj.id}
                      onClick={() => openDetail(proj)}
                      className={`p-4 rounded-xl bg-white border shadow-card hover:shadow-soft cursor-pointer transition space-y-3 ${
                        late ? 'border-rose-300' : 'border-slate-200/80 hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 leading-snug">{proj.name}</p>
                          <p className="text-xs text-slate-500 truncate mt-0.5">{proj.client_name}</p>
                        </div>
                        <Badge variant={priorityVariant(proj.priority)}>{PRIORITY_LABELS[proj.priority]}</Badge>
                      </div>

                      <div>
                        <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                          <span>Progresso</span>
                          <span className="font-semibold text-slate-700">{proj.progress}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${proj.status === 'concluido' ? 'bg-emerald-500' : 'bg-indigo-600'}`}
                            style={{ width: `${proj.progress}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className={`inline-flex items-center gap-1 ${late ? 'text-rose-600 font-semibold' : ''}`}>
                          {late ? <AlertTriangle className="w-3 h-3" /> : <Calendar className="w-3 h-3" />}
                          {formatDate(proj.due_date)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {proj.estimated_hours}h
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {proj.responsible_name ? (
                            <>
                              <Avatar name={proj.responsible_name} color={proj.responsible_color} size="xs" />
                              <span className="truncate">{proj.responsible_name.split(' ')[0]}</span>
                            </>
                          ) : (
                            <span className="text-amber-600">Sem dev</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-0.5"><Paperclip className="w-3 h-3" />{proj.files_count || 0}</span>
                          <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-3 h-3" />{proj.comments_count || 0}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* List */}
      {tab === 'list' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">Projeto / Cliente</th>
                  <th className="px-4 py-3">Responsável</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Esforço / Complex.</th>
                  <th className="px-4 py-3">Prazo</th>
                  <th className="px-4 py-3">Progresso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {projects.map((p) => (
                  <tr key={p.id} onClick={() => openDetail(p)} className="hover:bg-slate-50 cursor-pointer">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-slate-500">{p.client_name}</p>
                    </td>
                    <td className="px-4 py-3.5">{p.responsible_name || '—'}</td>
                    <td className="px-4 py-3.5">
                      <Badge variant={p.status === 'concluido' ? 'emerald' : p.status === 'revisao' ? 'amber' : 'indigo'}>
                        {PROJECT_STATUS_LABELS[p.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">{p.estimated_hours}h · {COMPLEXITY_LABELS[p.complexity]}</td>
                    <td className={`px-4 py-3.5 ${isOverdue(p.due_date, p.status) ? 'text-rose-600 font-semibold' : ''}`}>
                      {formatDate(p.due_date)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold">{p.progress}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Workload (Admin only) */}
      {tab === 'workload' && isAdmin && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200/70 text-xs text-indigo-900">
            A carga é calculada considerando <strong>horas estimadas</strong>, <strong>peso por complexidade</strong> (Simples 0.9×, Média 1.0×, Alta 1.15×), <strong>prazos atrasados</strong> e capacidade semanal de cada desenvolvedor.
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
            {workload.map((dev) => {
              const barColor = dev.utilization_pct >= 85 ? 'bg-rose-500' : dev.utilization_pct >= 65 ? 'bg-amber-500' : 'bg-emerald-500';
              const statusVariant = dev.overload_status === 'sobrecarregado' ? 'rose' : dev.overload_status === 'atencao' ? 'amber' : 'emerald';
              const statusLabel = dev.overload_status === 'sobrecarregado' ? 'Sobrecarregado' : dev.overload_status === 'atencao' ? 'Atenção' : 'Disponível';
              return (
                <Card key={dev.id} className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={dev.name} color={dev.avatar_color} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{dev.name}</p>
                        <p className="text-xs text-slate-500 truncate">{dev.role_title}</p>
                      </div>
                    </div>
                    <Badge variant={statusVariant}>{statusLabel}</Badge>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-slate-600">
                        {dev.active_projects_count} proj. · <strong>{dev.estimated_hours}h</strong> ({dev.weighted_hours}h pond.)
                      </span>
                      <span className="font-bold text-slate-900">{dev.utilization_pct}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${dev.utilization_pct}%` }} />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Capacidade: {dev.weekly_capacity_hours}h/semana · {dev.completed_projects_count} entregues
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase">Projetos ativos</p>
                    {dev.projects.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhum projeto ativo.</p>
                    ) : (
                      dev.projects.map((p) => (
                        <div key={p.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1.5">
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                            <span className="text-slate-500 shrink-0">{p.estimated_hours}h</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">{COMPLEXITY_LABELS[p.complexity]} · {formatDate(p.due_date)}</span>
                            <select
                              value={dev.id}
                              onChange={(e) => handleReassign(p.id, e.target.value)}
                              className="text-[11px] px-2 py-0.5 rounded border border-slate-200 bg-white"
                              title="Redistribuir projeto"
                            >
                              {devs.map((d) => <option key={d.id} value={d.id}>{d.name?.split(' ')[0]}</option>)}
                            </select>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Criar Projeto (Admin) */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Criar novo projeto">
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nome do projeto *</label>
              <input required value={newProj.name} onChange={(e) => setNewProj({ ...newProj, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cliente *</label>
              <input required value={newProj.client_name} onChange={(e) => setNewProj({ ...newProj, client_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contato do cliente</label>
              <input value={newProj.client_contact} onChange={(e) => setNewProj({ ...newProj, client_contact: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Responsável (Produção)</label>
              <select value={newProj.responsible_id} onChange={(e) => setNewProj({ ...newProj, responsible_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                <option value="">Atribuir depois</option>
                {devs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Início</label>
              <input type="date" value={newProj.start_date} onChange={(e) => setNewProj({ ...newProj, start_date: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Prazo</label>
              <input type="date" value={newProj.due_date} onChange={(e) => setNewProj({ ...newProj, due_date: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Prioridade</label>
              <select value={newProj.priority} onChange={(e) => setNewProj({ ...newProj, priority: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white">
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Horas est.</label>
              <input type="number" min={1} value={newProj.estimated_hours} onChange={(e) => setNewProj({ ...newProj, estimated_hours: Number(e.target.value) })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Briefing</label>
            <textarea rows={2} value={newProj.briefing} onChange={(e) => setNewProj({ ...newProj, briefing: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Escopo</label>
            <textarea rows={2} value={newProj.scope} onChange={(e) => setNewProj({ ...newProj, scope: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm">Cancelar</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">Criar projeto</button>
          </div>
        </form>
      </Modal>

      {/* Modal Detalhe do Projeto */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name || ''}
        subtitle={detail ? `${detail.client_name}${detail.client_contact ? ' · ' + detail.client_contact : ''}` : ''}
        size="xl"
      >
        {detail && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <select
                  value={detail.status}
                  onChange={(e) => handleUpdateStatus(detail.id, e.target.value as ProjectStatus)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  {PROJECT_STAGES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>)}
                </select>
                {isAdmin && (
                  <select
                    value={detail.responsible_id || ''}
                    onChange={(e) => handleReassign(detail.id, e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">Sem responsável</option>
                    {devs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                )}
                <Badge variant={priorityVariant(detail.priority)}>{PRIORITY_LABELS[detail.priority]}</Badge>
                <span className="text-slate-600 font-medium">{detail.estimated_hours}h · {COMPLEXITY_LABELS[detail.complexity]}</span>
              </div>
              <span className="text-xs font-bold text-indigo-700">{detail.progress}% concluído</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl border border-slate-100 bg-white">
                <p className="text-[11px] font-semibold text-slate-500 uppercase mb-1">Briefing</p>
                <p className="text-xs text-slate-700 leading-relaxed">{detail.briefing || 'Sem briefing informado.'}</p>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-100 bg-white">
                <p className="text-[11px] font-semibold text-slate-500 uppercase mb-1">Escopo</p>
                <p className="text-xs text-slate-700 leading-relaxed">{detail.scope || 'Sem escopo informado.'}</p>
              </div>
            </div>

            {/* Etapas / Checklist */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-700 uppercase">Etapas de entrega ({tasks.filter((t) => t.is_completed).length}/{tasks.length})</h4>
              <form onSubmit={handleAddTask} className="flex gap-2">
                <input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Nova etapa..." className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs" />
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold">Adicionar</button>
              </form>
              <div className="space-y-1.5">
                {tasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleToggleTask(t)}
                    className="w-full flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-100 hover:bg-slate-50 text-left text-xs transition"
                  >
                    {t.is_completed ? <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" /> : <Square className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span className={t.is_completed ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}>{t.title}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Arquivos */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-700 uppercase flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" /> Arquivos ({files.length})
                </h4>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer hover:bg-indigo-100">
                  <Upload className="w-3.5 h-3.5" /> Anexar arquivo
                  <input type="file" className="hidden" onChange={handleUploadFile} />
                </label>
              </div>
              {files.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhum arquivo anexado.</p>
              ) : (
                <div className="space-y-1.5">
                  {files.map((f) => (
                    <div key={f.id} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{f.original_name}</p>
                        <p className="text-[11px] text-slate-400">{formatBytes(f.size_bytes)} · {f.uploaded_by_name}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a href={api.downloadUrl(`/api/projects/${detail.id}/files/${f.id}/download`)} className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50" title="Baixar">
                          <Download className="w-4 h-4" />
                        </a>
                        <button onClick={() => handleDeleteFile(f.id)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50" title="Remover">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Comentários */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-700 uppercase">Comentários ({comments.length})</h4>
              <form onSubmit={handleAddComment} className="flex gap-2">
                <input value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Escreva uma atualização..." className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs" />
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold">Enviar</button>
              </form>
              <div className="space-y-2 max-h-[200px] overflow-y-auto kanban-scroll">
                {comments.map((cm) => (
                  <div key={cm.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">{cm.user_name || 'Sistema'}</span>
                      <span className="text-[10px] text-slate-400">{formatDateTime(cm.created_at)}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{cm.content}</p>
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
