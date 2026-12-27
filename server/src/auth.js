import crypto from 'node:crypto';
import { queryOne, safeJsonParse } from './db.js';

function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) {
    return process.env.JWT_SECRET.trim();
  }
  // Fallback determinístico apenas para dev local sem JWT_SECRET
  return crypto
    .createHash('sha256')
    .update(process.env.DATABASE_URL || 'company-os-dev-fallback-secret')
    .digest('hex');
}

export const DEFAULT_PERMISSIONS = {
  admin: {
    dashboard: true,
    crm: true,
    import_leads: true,
    create_own_lead: true,
    delegate_clients: true,
    production: true,
    view_all_projects: true,
    manage_team: true,
    indicators: 'all',
    monitoring: true,
  },
  marketing: {
    dashboard: false,
    crm: true,
    import_leads: false,
    create_own_lead: true,
    delegate_clients: false,
    production: false,
    view_all_projects: false,
    manage_team: false,
    indicators: 'own',
    monitoring: false,
  },
  production: {
    dashboard: false,
    crm: false,
    import_leads: false,
    create_own_lead: false,
    delegate_clients: false,
    production: true,
    view_all_projects: false,
    manage_team: false,
    indicators: 'own',
    monitoring: false,
  },
};

export function normalizePermissions(sector, customPerms = {}) {
  const base = DEFAULT_PERMISSIONS[sector] || DEFAULT_PERMISSIONS.production;
  if (sector === 'admin') return { ...DEFAULT_PERMISSIONS.admin };

  const merged = { ...base };
  merged.dashboard = false;
  merged.import_leads = false;
  merged.delegate_clients = false;
  merged.view_all_projects = false;
  merged.manage_team = false;
  merged.monitoring = false;

  if (sector === 'marketing') {
    merged.crm = true;
    merged.create_own_lead = customPerms.create_own_lead !== false;
    merged.production = false;
    merged.indicators = customPerms.indicators === 'none' ? 'none' : 'own';
  } else if (sector === 'production') {
    merged.crm = false;
    merged.create_own_lead = false;
    merged.production = true;
    merged.indicators = customPerms.indicators === 'none' ? 'none' : 'own';
  }
  return merged;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf-8');
}

export function signToken(payload, expiresInSeconds = 60 * 60 * 24) {
  const secret = getJwtSecret();
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }));
  const data = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${data}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expectedSig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  const payload = safeJsonParse(base64UrlDecode(body), null);
  if (!payload) return null;
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

export function sanitizeUser(row) {
  if (!row) return null;
  const permissions = normalizePermissions(row.sector, safeJsonParse(row.permissions_json, {}));
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    sector: row.sector,
    role_title:
      row.role_title ||
      (row.sector === 'admin'
        ? 'Administrador Principal'
        : row.sector === 'marketing'
        ? 'Marketing'
        : 'Produção'),
    permissions,
    status: row.status,
    weekly_capacity_hours: Number(row.weekly_capacity_hours ?? 36),
    avatar_color: row.avatar_color || '#4F46E5',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  if (req.query?.token && typeof req.query.token === 'string') return req.query.token;
  return null;
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export const requireAuth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  const payload = verifyToken(token);
  if (!payload || !payload.sub) {
    return res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
  }
  const userRow = await queryOne('SELECT * FROM users WHERE id = $1', [payload.sub]);
  if (!userRow) {
    return res.status(401).json({ error: 'Usuário não encontrado.' });
  }
  if (userRow.status !== 'active') {
    return res.status(403).json({ error: 'Esta conta foi desativada pelo administrador.' });
  }
  if (payload.sid) {
    const session = await queryOne(
      'SELECT * FROM sessions WHERE token_id = $1 AND user_id = $2',
      [payload.sid, userRow.id]
    );
    if (!session || session.logout_at) {
      return res.status(401).json({ error: 'Sessão encerrada. Faça login novamente.' });
    }
    req.sessionRecord = session;
  }
  req.user = sanitizeUser(userRow);
  req.tokenId = payload.sid;
  next();
});

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.sector !== 'admin') {
    return res.status(403).json({ error: 'Acesso restrito ao administrador principal.' });
  }
  next();
}

export function requireSector(...sectors) {
  return (req, res, next) => {
    if (!req.user || !sectors.includes(req.user.sector)) {
      return res.status(403).json({ error: 'Seu setor não tem permissão para acessar este recurso.' });
    }
    next();
  };
}

export function requirePermission(permKey) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Não autenticado.' });
    if (req.user.sector === 'admin') return next();
    const val = req.user.permissions?.[permKey];
    if (!val || val === 'none') {
      return res.status(403).json({ error: 'Você não possui permissão para realizar esta ação.' });
    }
    next();
  };
}
