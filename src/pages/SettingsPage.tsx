import React, { useEffect, useState } from 'react';
import { Save, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { Card, Toast } from '../components/UI';

export function SettingsPage() {
  const [form, setForm] = useState({
    company_name: 'Company OS',
    company_subtitle: 'Gestão Integrada de Operações',
    idle_timeout_minutes: '5',
    default_weekly_capacity_hours: '36',
    transparent_monitoring_notice: '',
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    api.get('/api/settings').then((res) => {
      setForm((prev) => ({ ...prev, ...res.settings }));
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/api/settings', form);
      setToast({ msg: 'Configurações salvas com sucesso.', type: 'success' });
    } catch (err: any) {
      setToast({ msg: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Identidade da plataforma</h3>
            <p className="text-xs text-slate-500">Nome exibido no painel lateral e telas administrativas.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da empresa / sistema</label>
              <input
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subtítulo</label>
              <input
                value={form.company_subtitle}
                onChange={(e) => setForm({ ...form, company_subtitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Monitoramento & capacidade
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tempo para status Ausente (min)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={form.idle_timeout_minutes}
                onChange={(e) => setForm({ ...form, idle_timeout_minutes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Capacidade padrão semanal (h)</label>
              <input
                type="number"
                min={10}
                max={60}
                value={form.default_weekly_capacity_hours}
                onChange={(e) => setForm({ ...form, default_weekly_capacity_hours: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Aviso de monitoramento transparente</label>
            <textarea
              rows={3}
              value={form.transparent_monitoring_notice}
              onChange={(e) => setForm({ ...form, transparent_monitoring_notice: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Salvando...' : 'Salvar configurações'}
            </button>
          </div>
        </form>
      </Card>
      <Toast message={toast?.msg || null} type={toast?.type} onClose={() => setToast(null)} />
    </div>
  );
}
