import express from 'express';
import { query, queryAll, queryOne, logActivity, safeJsonParse } from '../db.js';
import { hashPassword, normalizePermissions, sanitizeUser, requireAuth, requireAdmin, asyncHandler } from '../auth.js';

const router = express.Router();
const AVATAR_COLORS = ['#4F46E5', '#0EA5E9', '#10B981', '#8B5CF6', '#F59E0B', '#EC4899', '#14B8A6', '#EF4444'];

router.use(requireAuth);

router.get(
  '/options',
  asyncHandler(async (req, res) => {
    const sectorFilter = req.query.sector;
    if (sectorFilter && !['admin', 'marketing', 'production'].includes(sectorFilter)) {
      return res.status(400).json({ error: 'Setor inválido.' });
    }
    if (req.user.sector === 'production') {
      return res.json({
        users: [{ id: req.user.id, name: req.user.name, sector: req.user.sector, avatar_color: req.user.avatar_color }],
      });
    }
    const rows = sectorFilter
      ? await queryAll(
          `SELECT id, name, email, sector, role_title, status, weekly_capacity_hours, avatar_color
           FROM users WHERE status = 'active' AND sector = $1 ORDER BY name ASC`,
          [sectorFilter]
        )
      : await queryAll(
          `SELECT id, name, email, sector, role_title, status, weekly_capacity_hours, avatar_color
           FROM users WHERE status = 'active' ORDER BY sector ASC, name ASC`
        );
    res.json({ users: rows });
  })
);

router.use(requireAdmin);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rows = await queryAll(
      `SELECT * FROM users
       ORDER BY CASE sector WHEN 'admin' THEN 0 WHEN 'marketing' THEN 1 ELSE 2 END, name ASC`
    );
    res.json({ users: rows.map(sanitizeUser) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, email, password, sector, role_title, permissions, status, weekly_capacity_hours, avatar_color } =
      req.body || {};

    if (!name || !email || !password || !sector) {
      return res.status(400).json({ error: 'Nome, e-mail, senha inicial e setor são obrigatórios.' });
    }
    if (!['admin', 'marketing', 'production'].includes(sector)) {
      return res.status(400).json({ error: 'Setor inválido.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'A senha inicial deve ter pelo menos 6 caracteres.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const exists = await queryOne('SELECT id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
    if (exists) {
      return res.status(409).json({ error: 'Já existe uma conta cadastrada com este e-mail.' });
    }

    const safePerms = normalizePermissions(sector, permissions || {});
    const color = avatar_color || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const accountStatus = status === 'inactive' ? 'inactive' : 'active';
    const capacity = Number(weekly_capacity_hours) > 0 ? Number(weekly_capacity_hours) : 36;

    const created = await queryOne(
      `INSERT INTO users (name, email, password_hash, sector, role_title, permissions_json, status, weekly_capacity_hours, avatar_color)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)
       RETURNING *`,
      [
        String(name).trim(),
        normalizedEmail,
        hashPassword(password),
        sector,
        String(role_title || '').trim(),
        JSON.stringify(safePerms),
        accountStatus,
        capacity,
        color,
      ]
    );

    await logActivity(req.user.id, 'user_created', `Criou a conta de ${created.name} (${created.sector}).`, 'user', created.id);
    res.status(201).json({ user: sanitizeUser(created) });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM users WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Usuário não encontrado.' });

    const { name, email, sector, role_title, permissions, status, weekly_capacity_hours, avatar_color, password } =
      req.body || {};

    const nextSector = sector && ['admin', 'marketing', 'production'].includes(sector) ? sector : existing.sector;
    const nextStatus = status && ['active', 'inactive'].includes(status) ? status : existing.status;

    if (id === req.user.id && nextStatus === 'inactive') {
      return res.status(400).json({ error: 'Você não pode desativar sua própria conta de administrador.' });
    }

    const nextEmail = email ? String(email).trim().toLowerCase() : existing.email;
    if (nextEmail !== existing.email) {
      const dup = await queryOne('SELECT id FROM users WHERE LOWER(email) = $1 AND id != $2', [nextEmail, id]);
      if (dup) return res.status(409).json({ error: 'Outro usuário já utiliza este e-mail.' });
    }

    const mergedPerms = normalizePermissions(
      nextSector,
      permissions !== undefined ? permissions : safeJsonParse(existing.permissions_json, {})
    );

    let nextPassHash = existing.password_hash;
    if (password && String(password).trim().length > 0) {
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
      }
      nextPassHash = hashPassword(password);
    }

    const updated = await queryOne(
      `UPDATE users
       SET name = $1, email = $2, password_hash = $3, sector = $4, role_title = $5,
           permissions_json = $6::jsonb, status = $7, weekly_capacity_hours = $8, avatar_color = $9,
           updated_at = NOW()
       WHERE id = $10
       RETURNING *`,
      [
        name ? String(name).trim() : existing.name,
        nextEmail,
        nextPassHash,
        nextSector,
        role_title !== undefined ? String(role_title).trim() : existing.role_title,
        JSON.stringify(mergedPerms),
        nextStatus,
        weekly_capacity_hours !== undefined && Number(weekly_capacity_hours) > 0
          ? Number(weekly_capacity_hours)
          : existing.weekly_capacity_hours,
        avatar_color || existing.avatar_color,
        id,
      ]
    );

    if (nextStatus === 'inactive') {
      await query(
        `UPDATE sessions SET logout_at = NOW(), status = 'offline' WHERE user_id = $1 AND logout_at IS NULL`,
        [id]
      );
    }

    await logActivity(req.user.id, 'user_updated', `Atualizou a conta de ${updated.name}.`, 'user', updated.id);
    res.json({ user: sanitizeUser(updated) });
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ error: 'Status inválido.' });
    }
    if (id === req.user.id && status === 'inactive') {
      return res.status(400).json({ error: 'Você não pode desativar sua própria conta.' });
    }
    const existing = await queryOne('SELECT * FROM users WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Usuário não encontrado.' });

    const updated = await queryOne(
      `UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, id]
    );
    if (status === 'inactive') {
      await query(
        `UPDATE sessions SET logout_at = NOW(), status = 'offline' WHERE user_id = $1 AND logout_at IS NULL`,
        [id]
      );
    }
    await logActivity(
      req.user.id,
      'user_status',
      `${status === 'active' ? 'Ativou' : 'Desativou'} a conta de ${updated.name}.`,
      'user',
      updated.id
    );
    res.json({ user: sanitizeUser(updated) });
  })
);

export default router;
