export function formatCurrency(value: number | null | undefined) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

export function formatCurrencyFull(value: number | null | undefined) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value || 0));
}

export function formatDuration(totalSeconds: number | null | undefined) {
  const s = Math.max(0, Math.floor(Number(totalSeconds || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}min`;
}

export function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const clean = value.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return value;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return '—';
  const normalized = value.replace('T', ' ').slice(0, 16);
  const [datePart, timePart] = normalized.split(' ');
  return `${formatDate(datePart)}${timePart ? ' ' + timePart : ''}`;
}

export function formatTime(value: string | null | undefined) {
  if (!value) return '—';
  const match = value.match(/(\d{2}:\d{2})/);
  return match ? match[1] : '—';
}

export function formatBytes(bytes: number) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getInitials(name: string) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const SECTOR_LABELS: Record<string, string> = {
  admin: 'Admin',
  marketing: 'Marketing',
  production: 'Produção',
};

export const STAGE_LABELS: Record<string, string> = {
  novo: 'Novo lead',
  em_abordagem: 'Em abordagem',
  interessado: 'Interessado',
  reuniao_agendada: 'Reunião agendada',
  encaminhado: 'Encaminhado',
  fechado: 'Fechado',
  perdido: 'Perdido',
};

export const INTEREST_LABELS: Record<string, string> = {
  baixo: 'Baixo',
  medio: 'Médio',
  alto: 'Alto',
  muito_alto: 'Muito alto',
};

export const PROJECT_STATUS_LABELS: Record<string, string> = {
  fila: 'Fila de produção',
  desenvolvimento: 'Em desenvolvimento',
  revisao: 'Em revisão',
  concluido: 'Concluído',
};

export const PRIORITY_LABELS: Record<string, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
};

export const COMPLEXITY_LABELS: Record<string, string> = {
  simples: 'Simples',
  media: 'Média',
  alta: 'Alta',
};

export function isOverdue(dueDate: string | null | undefined, status: string) {
  if (!dueDate || status === 'concluido') return false;
  return dueDate.slice(0, 10) < new Date().toISOString().slice(0, 10);
}
