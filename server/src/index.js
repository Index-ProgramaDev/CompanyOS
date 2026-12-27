import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureDbInitialized } from './db.js';

import authRoutes from './routes/auth.js';
import teamRoutes from './routes/team.js';
import leadsRoutes from './routes/leads.js';
import delegatedRoutes from './routes/delegated.js';
import projectsRoutes from './routes/projects.js';
import monitoringRoutes from './routes/monitoring.js';
import indicatorsRoutes from './routes/indicators.js';
import settingsRoutes from './routes/settings.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', async (req, res) => {
  const dbConfigured = Boolean(
    process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL
  );
  const adminEnvConfigured = Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD);
  const jwtSecretConfigured = Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.trim());
  let dbConnected = false;
  let usersCount = null;
  let dbError = null;

  if (dbConfigured) {
    try {
      await ensureDbInitialized();
      const { queryOne } = await import('./db.js');
      const row = await queryOne('SELECT COUNT(*)::int AS count FROM users');
      dbConnected = true;
      usersCount = row?.count ?? 0;
    } catch (err) {
      dbError = err.message;
    }
  }

  res.json({
    status: dbConnected ? 'ok' : 'degraded',
    service: 'company-os-api',
    db_configured: dbConfigured,
    db_connected: dbConnected,
    users_count: usersCount,
    admin_env_configured: adminEnvConfigured,
    jwt_secret_configured: jwtSecretConfigured,
    error: dbError,
  });
});

// Garante schema PostgreSQL aplicado antes de qualquer rota /api
app.use('/api', async (req, res, next) => {
  try {
    await ensureDbInitialized();
    next();
  } catch (err) {
    console.error('DB Init Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/team', teamRoutes);
app.use('/api/leads', leadsRoutes);
app.use('/api/delegated', delegatedRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/indicators', indicatorsRoutes);
app.use('/api/settings', settingsRoutes);

const distDir = path.resolve(__dirname, '../../dist');
if (!process.env.VERCEL && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Rota não encontrada.' });
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('API Error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Erro interno do servidor.' });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Company OS API rodando em http://localhost:${PORT}`);
  });
}

export default app;
