import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword, DEFAULT_PERMISSIONS } from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Inicializa um banco PostgreSQL real (Neon / Supabase / Vercel Postgres)
 * usando DATABASE_URL do arquivo .env.
 *
 * Uso:
 *   npm install pg
 *   npm run db:init
 */
async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Defina DATABASE_URL no seu arquivo .env antes de executar npm run db:init');
    process.exit(1);
  }

  let pg;
  try {
    pg = await import('pg');
  } catch {
    console.error('Pacote "pg" não encontrado. Execute: npm install pg');
    process.exit(1);
  }

  const pool = new pg.default.Pool({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes('localhost') ? false : { rejectUnauthorized: false },
  });

  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf-8');
    await pool.query(sql);
    console.log('Schema PostgreSQL aplicado com sucesso.');

    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;
    const adminName = process.env.ADMIN_NAME || 'Administrador Principal';

    if (adminEmail && adminPassword) {
      await pool.query(
        `INSERT INTO users (name, email, password_hash, sector, role_title, permissions_json, status, weekly_capacity_hours, avatar_color)
         VALUES ($1, $2, $3, 'admin', 'Diretor de Operações', $4::jsonb, 'active', 40, '#4F46E5')
         ON CONFLICT (email) DO NOTHING`,
        [
          adminName,
          adminEmail.trim().toLowerCase(),
          hashPassword(adminPassword),
          JSON.stringify(DEFAULT_PERMISSIONS.admin),
        ]
      );
      console.log(`Conta admin garantida para: ${adminEmail}`);
    } else {
      console.log('Dica: defina ADMIN_EMAIL e ADMIN_PASSWORD no .env para criar o primeiro admin automaticamente.');
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Erro ao inicializar banco:', err);
  process.exit(1);
});
