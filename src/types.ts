export type Sector = 'admin' | 'marketing' | 'production';
export type AccountStatus = 'active' | 'inactive';
export type LeadStage =
  | 'novo'
  | 'em_abordagem'
  | 'interessado'
  | 'reuniao_agendada'
  | 'encaminhado'
  | 'fechado'
  | 'perdido';
export type InterestLevel = 'baixo' | 'medio' | 'alto' | 'muito_alto';
export type ProjectStatus = 'fila' | 'desenvolvimento' | 'revisao' | 'concluido';
export type Priority = 'baixa' | 'media' | 'alta';
export type Complexity = 'simples' | 'media' | 'alta';

export interface Permissions {
  dashboard: boolean;
  crm: boolean;
  import_leads: boolean;
  create_own_lead: boolean;
  delegate_clients: boolean;
  production: boolean;
  view_all_projects: boolean;
  manage_team: boolean;
  indicators: 'all' | 'own' | 'none';
  monitoring: boolean;
}

export interface User {
  id: number;
  name: string;
  email: string;
  sector: Sector;
  role_title: string;
  permissions: Permissions;
  status: AccountStatus;
  weekly_capacity_hours: number;
  avatar_color: string;
  created_at?: string;
  updated_at?: string;
}

export interface Lead {
  id: number;
  company_name: string;
  contact_name: string;
  phone: string;
  email: string;
  current_website: string;
  service_type: string;
  interest_level: InterestLevel;
  stage: LeadStage;
  origin: 'manual' | 'import';
  owner_id: number | null;
  owner_name?: string;
  owner_color?: string;
  delegated_to_id?: number | null;
  delegated_to_name?: string;
  delegated_by_id?: number | null;
  delegated_by_name?: string;
  delegated_at?: string | null;
  delegation_note?: string;
  meeting_date?: string | null;
  next_action: string;
  notes: string;
  estimated_value: number;
  interactions_count?: number;
  created_at: string;
  updated_at: string;
}

export interface LeadInteraction {
  id: number;
  lead_id: number;
  user_id: number | null;
  user_name?: string;
  user_sector?: Sector;
  user_color?: string;
  type: string;
  content: string;
  created_at: string;
}

export interface Contract {
  id: number;
  client_id: number | null;
  lead_id: number | null;
  client_company?: string;
  title: string;
  value: number;
  status: 'proposta' | 'enviado' | 'fechado' | 'perdido';
  owner_id: number | null;
  owner_name?: string;
  closed_by_id?: number | null;
  closed_by_name?: string;
  closed_at?: string | null;
  notes: string;
  created_at: string;
}

export interface DelegatedClient {
  id: number;
  lead_id: number | null;
  company_name: string;
  contact_name: string;
  phone: string;
  email: string;
  current_website: string;
  referred_by_id: number | null;
  referred_by_name?: string;
  negotiated_by_id: number | null;
  negotiated_by_name?: string;
  closed_by_id: number | null;
  closed_by_name?: string;
  status: 'em_negociacao' | 'ativo' | 'inativo' | 'perdido';
  lead_stage?: LeadStage;
  service_type?: string;
  interest_level?: InterestLevel;
  delegated_at?: string;
  delegation_note?: string;
  estimated_value?: number;
  meeting_date?: string;
  projects_count?: number;
  contracts_count?: number;
  closed_value?: number;
  projects?: Array<{
    id: number;
    name: string;
    status: ProjectStatus;
    progress: number;
    due_date?: string;
    responsible_name?: string;
  }>;
  created_at: string;
}

export interface Project {
  id: number;
  client_id: number | null;
  contract_id: number | null;
  client_name: string;
  client_contact: string;
  name: string;
  briefing: string;
  scope: string;
  responsible_id: number | null;
  responsible_name?: string;
  responsible_color?: string;
  responsible_role?: string;
  start_date: string | null;
  due_date: string | null;
  priority: Priority;
  status: ProjectStatus;
  estimated_hours: number;
  complexity: Complexity;
  progress: number;
  tasks_total?: number;
  tasks_completed?: number;
  files_count?: number;
  comments_count?: number;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectTask {
  id: number;
  project_id: number;
  title: string;
  is_completed: number;
  assigned_to_id: number | null;
  assigned_to_name?: string;
  due_date?: string | null;
  completed_at?: string | null;
}

export interface ProjectComment {
  id: number;
  project_id: number;
  user_id: number | null;
  user_name?: string;
  user_sector?: Sector;
  user_color?: string;
  content: string;
  created_at: string;
}

export interface ProjectFile {
  id: number;
  project_id: number;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by_name?: string;
  created_at: string;
}

export interface WorkloadItem {
  id: number;
  name: string;
  email: string;
  role_title: string;
  weekly_capacity_hours: number;
  avatar_color: string;
  status: AccountStatus;
  active_projects_count: number;
  completed_projects_count: number;
  estimated_hours: number;
  weighted_hours: number;
  overdue_count: number;
  utilization_pct: number;
  overload_status: 'disponivel' | 'atencao' | 'sobrecarregado';
  projects: Array<{
    id: number;
    name: string;
    client_name: string;
    status: ProjectStatus;
    priority: Priority;
    complexity: Complexity;
    estimated_hours: number;
    due_date: string | null;
    progress: number;
  }>;
}

export type PageKey =
  | 'dashboard'
  | 'team'
  | 'monitoring'
  | 'indicators'
  | 'crm'
  | 'production'
  | 'delegated'
  | 'settings';
