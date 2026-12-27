import express from 'express';
import crypto from 'node:crypto';
import { query, queryOne, logActivity, getSettingsMap } from '../db.js';
import { verifyPassword, signToken, sanitizeUser, requireAuth, asyncHandler } from '../auth.js';

const router = express.Router();

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Informe e-mail e senha.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const userRow = await queryOne('SELECT * FROM users WHERE LOWER(email) = $1', [normalizedEmail]);

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    if (userRow.status !== 'active') {
      return res.status(403).json({ error: 'Conta desativada. Procure o administrador.' });
    }

    const tokenId = crypto.randomUUID();
    await query(
      `INSERT INTO sessions (user_id, token_id, login_at, last_activity_at, last_heartbeat_at, status, work_date)
       VALUES ($1, $2, NOW(), NOW(), NOW(), 'online', CURRENT_DATE)`,
      [userRow.id, tokenId]
    );

    await logActivity(userRow.id, 'login', `${userRow.name} iniciou sessão na plataforma.`, 'user', userRow.id);

    const token = signToken({ sub: Number(userRow.id), sid: tokenId, sector: userRow.sector });
    const settings = await getSettingsMap();

    return res.json({
      token,
      user: sanitizeUser(userRow),
      monitoring_notice: settings.transparent_monitoring_notice,
      idle_timeout_minutes: Number(settings.idle_timeout_minutes || 5),
    });
  })
);

router.post(
  '/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (req.tokenId) {
      await query(
        `UPDATE sessions SET logout_at = NOW(), status = 'offline' WHERE token_id = $1 AND user_id = $2`,
        [req.tokenId, req.user.id]
      );
    }
    await logActivity(req.user.id, 'logout', `${req.user.name} encerrou a sessão.`, 'user', req.user.id);
    return res.json({ ok: true });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const settings = await getSettingsMap();
    return res.json({
      user: req.user,
      monitoring_notice: settings.transparent_monitoring_notice,
      idle_timeout_minutes: Number(settings.idle_timeout_minutes || 5),
      company_name: settings.company_name || 'Company OS',
    });
  })
);

export default router;
