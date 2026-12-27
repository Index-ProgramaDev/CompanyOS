import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;

export const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let pool = null;
let initPromise = null;

export function getPool() {
  if (!pool) {
    const connectionString =
      process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.POSTGRES_PRISMA_URL;

    if (!connectionString) {
      throw new Error(
        'DATABASE_URL não configurada. Adicione DATABASE_URL nas variáveis de ambiente da Vercel (ou no arquivo .env).'
      );
    }

    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

    pool = new Pool({
      connectionString,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function queryAll(text, params = []) {
  const res = await query(text, params);
  return res.rows;
}

export async function queryOne(text, params = []) {
  const res = await query(text, params);
  return res.rows[0] || null;
}

export async function ensureDbInitialized() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const sql = fs.readFileSync(SCHEMA_PATH, 'utf-8');
    await query(sql);

    // Garante coluna file_data caso banco já exista
    await query(`ALTER TABLE project_files ADD COLUMN IF NOT EXISTS file_data BYTEA;`);

    // Cria primeiro admin automaticamente se ADMIN_EMAIL e ADMIN_PASSWORD estiverem na Vercel
    const stripQuotes = (v) => String(v || '').trim().replace(/^["']|["']$/g, '').trim();
    const adminEmail = stripQuotes(process.env.ADMIN_EMAIL).toLowerCase();
    const adminPassword = stripQuotes(process.env.ADMIN_PASSWORD);
    const adminName = stripQuotes(process.env.ADMIN_NAME) || 'Administrador Principal';

    if (adminEmail && adminPassword) {
      const { hashPassword, DEFAULT_PERMISSIONS } = await import('./auth.js');
      const existing = await queryOne('SELECT id FROM users WHERE LOWER(email) = $1', [adminEmail]);
      if (!existing) {
        await query(
          `INSERT INTO users (name, email, password_hash, sector, role_title, permissions_json, status, weekly_capacity_hours, avatar_color)
           VALUES ($1, $2, $3, 'admin', 'Diretor de Operações', $4::jsonb, 'active', 40, '#4F46E5')`,
          [
            adminName,
            adminEmail,
            hashPassword(adminPassword),
            JSON.stringify(DEFAULT_PERMISSIONS.admin),
          ]
        );
      } else if (process.env.SYNC_ADMIN_PASSWORD === 'true') {
        await query(
          `UPDATE users SET password_hash = $1, status = 'active', updated_at = NOW() WHERE id = $2`,
          [hashPassword(adminPassword), existing.id]
        );
      }
    }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });
  return initPromise;
}

export async function logActivity(userId, action, description, entityType = null, entityId = null) {
  try {
    await query(
      `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, description)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId ?? null, action, entityType, entityId, description]
    );
  } catch (err) {
    console.error('Erro ao registrar atividade:', err.message);
  }
}

export function safeJsonParse(str, fallback = {}) {
  if (!str) return fallback;
  if (typeof str === 'object') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export async function getSettingsMap() {
  const rows = await queryAll('SELECT key, value FROM settings');
  const map = {};
  for (const row of rows) map[row.key] = row.value;
  return map;
}
