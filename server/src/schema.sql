-- Schema PostgreSQL completo para o Company OS (Neon, Supabase, Railway, Vercel Postgres)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  sector TEXT NOT NULL CHECK (sector IN ('admin', 'marketing', 'production')),
  role_title TEXT DEFAULT '',
  permissions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  weekly_capacity_hours NUMERIC(5,1) NOT NULL DEFAULT 36,
  avatar_color TEXT NOT NULL DEFAULT '#4F46E5',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_id TEXT NOT NULL UNIQUE,
  login_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  logout_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  active_seconds INTEGER NOT NULL DEFAULT 0,
  idle_seconds INTEGER NOT NULL DEFAULT 0,
  total_seconds INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'idle', 'offline')),
  work_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id INTEGER,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leads (
  id SERIAL PRIMARY KEY,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  current_website TEXT DEFAULT '',
  service_type TEXT DEFAULT '',
  interest_level TEXT NOT NULL DEFAULT 'medio' CHECK (interest_level IN ('baixo', 'medio', 'alto', 'muito_alto')),
  stage TEXT NOT NULL DEFAULT 'novo' CHECK (stage IN ('novo', 'em_abordagem', 'interessado', 'reuniao_agendada', 'encaminhado', 'fechado', 'perdido')),
  origin TEXT NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual', 'import')),
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  delegated_to_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  delegated_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  delegated_at TIMESTAMPTZ,
  delegation_note TEXT DEFAULT '',
  meeting_date TIMESTAMPTZ,
  next_action TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  estimated_value NUMERIC(12,2) DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lead_interactions (
  id SERIAL PRIMARY KEY,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'nota' CHECK (type IN ('nota', 'ligacao', 'email', 'whatsapp', 'reuniao', 'encaminhamento', 'status', 'proposta', 'contrato')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  lead_id INTEGER UNIQUE REFERENCES leads(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  current_website TEXT DEFAULT '',
  referred_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  negotiated_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  closed_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'em_negociacao' CHECK (status IN ('em_negociacao', 'ativo', 'inativo', 'perdido')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contracts (
  id SERIAL PRIMARY KEY,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  value NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'proposta' CHECK (status IN ('proposta', 'enviado', 'fechado', 'perdido')),
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  closed_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  contract_id INTEGER REFERENCES contracts(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_contact TEXT DEFAULT '',
  name TEXT NOT NULL,
  briefing TEXT DEFAULT '',
  scope TEXT DEFAULT '',
  responsible_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  start_date DATE,
  due_date DATE,
  priority TEXT NOT NULL DEFAULT 'media' CHECK (priority IN ('baixa', 'media', 'alta')),
  status TEXT NOT NULL DEFAULT 'fila' CHECK (status IN ('fila', 'desenvolvimento', 'revisao', 'concluido')),
  estimated_hours NUMERIC(6,1) NOT NULL DEFAULT 8,
  complexity TEXT NOT NULL DEFAULT 'media' CHECK (complexity IN ('simples', 'media', 'alta')),
  progress INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_tasks (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_to_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_comments (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_files (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  uploaded_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime_type TEXT DEFAULT 'application/octet-stream',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  file_data BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO settings (key, value) VALUES
  ('company_name', 'Company OS'),
  ('company_subtitle', 'Gestão Integrada de Operações'),
  ('idle_timeout_minutes', '5'),
  ('default_weekly_capacity_hours', '36'),
  ('transparent_monitoring_notice', 'Monitoramento transparente ativo: registramos apenas tempo de sessão, atividade na plataforma e entregas. Sem captura de telas ou registro de teclas.')
ON CONFLICT (key) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_leads_owner ON leads(owner_id);
CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_leads_delegated ON leads(delegated_to_id);
CREATE INDEX IF NOT EXISTS idx_projects_responsible ON projects(responsible_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_sessions_user_date ON sessions(user_id, work_date);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_id, created_at);
