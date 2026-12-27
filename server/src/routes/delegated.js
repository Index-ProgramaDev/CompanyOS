import express from 'express';
import { query, queryAll, queryOne, logActivity } from '../db.js';
import { requireAuth, requireAdmin, asyncHandler } from '../auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireAdmin);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const clients = await queryAll(
      `SELECT c.*,
              l.stage AS lead_stage,
              l.service_type,
              l.interest_level,
              l.delegated_at,
              l.delegation_note,
              l.estimated_value,
              l.meeting_date,
              rb.name AS referred_by_name,
              nb.name AS negotiated_by_name,
              cb.name AS closed_by_name,
              (SELECT COUNT(*)::int FROM projects p WHERE p.client_id = c.id) AS projects_count,
              (SELECT COUNT(*)::int FROM contracts ct WHERE ct.client_id = c.id) AS contracts_count,
              (SELECT COALESCE(SUM(ct.value), 0)::float8 FROM contracts ct WHERE ct.client_id = c.id AND ct.status = 'fechado') AS closed_value
       FROM clients c
       LEFT JOIN leads l ON l.id = c.lead_id
       LEFT JOIN users rb ON rb.id = c.referred_by_id
       LEFT JOIN users nb ON nb.id = c.negotiated_by_id
       LEFT JOIN users cb ON cb.id = c.closed_by_id
       ORDER BY COALESCE(l.delegated_at, c.created_at) DESC, c.id DESC`
    );

    const contracts = await queryAll(
      `SELECT ct.*,
              c.company_name AS client_company,
              o.name AS owner_name,
              cb.name AS closed_by_name
       FROM contracts ct
       LEFT JOIN clients c ON c.id = ct.client_id
       LEFT JOIN users o ON o.id = ct.owner_id
       LEFT JOIN users cb ON cb.id = ct.closed_by_id
       ORDER BY ct.created_at DESC`
    );

    const projectsByClient = await queryAll(
      `SELECT p.id, p.client_id, p.name, p.status, p.progress, p.due_date, u.name AS responsible_name
       FROM projects p
       LEFT JOIN users u ON u.id = p.responsible_id
       WHERE p.client_id IS NOT NULL`
    );

    const projMap = {};
    for (const p of projectsByClient) {
      if (!projMap[p.client_id]) projMap[p.client_id] = [];
      projMap[p.client_id].push(p);
    }

    res.json({
      clients: clients.map((c) => ({ ...c, projects: projMap[c.id] || [] })),
      contracts,
    });
  })
);

router.get(
  '/:clientId/history',
  asyncHandler(async (req, res) => {
    const clientId = Number(req.params.clientId);
    const client = await queryOne(
      `SELECT c.*,
              l.delegated_at, l.delegation_note, l.service_type, l.stage AS lead_stage,
              rb.name AS referred_by_name,
              nb.name AS negotiated_by_name,
              cb.name AS closed_by_name
       FROM clients c
       LEFT JOIN leads l ON l.id = c.lead_id
       LEFT JOIN users rb ON rb.id = c.referred_by_id
       LEFT JOIN users nb ON nb.id = c.negotiated_by_id
       LEFT JOIN users cb ON cb.id = c.closed_by_id
       WHERE c.id = $1`,
      [clientId]
    );

    if (!client) return res.status(404).json({ error: 'Cliente não encontrado.' });

    const interactions = client.lead_id
      ? await queryAll(
          `SELECT li.*, u.name AS user_name, u.sector AS user_sector, u.avatar_color AS user_color
           FROM lead_interactions li
           LEFT JOIN users u ON u.id = li.user_id
           WHERE li.lead_id = $1
           ORDER BY li.created_at DESC, li.id DESC`,
          [client.lead_id]
        )
      : [];

    const contracts = await queryAll(
      `SELECT ct.*, o.name AS owner_name, cb.name AS closed_by_name
       FROM contracts ct
       LEFT JOIN users o ON o.id = ct.owner_id
       LEFT JOIN users cb ON cb.id = ct.closed_by_id
       WHERE ct.client_id = $1
       ORDER BY ct.created_at DESC`,
      [clientId]
    );

    const projects = await queryAll(
      `SELECT p.*, u.name AS responsible_name
       FROM projects p
       LEFT JOIN users u ON u.id = p.responsible_id
       WHERE p.client_id = $1
       ORDER BY p.created_at DESC`,
      [clientId]
    );

    res.json({ client, interactions, contracts, projects });
  })
);

router.post(
  '/contracts',
  asyncHandler(async (req, res) => {
    const { client_id, lead_id, title, value, status = 'proposta', notes = '' } = req.body || {};
    if (!title || value === undefined) {
      return res.status(400).json({ error: 'Informe título e valor da proposta/contrato.' });
    }
    const safeStatus = ['proposta', 'enviado', 'fechado', 'perdido'].includes(status) ? status : 'proposta';

    let resolvedClientId = client_id ? Number(client_id) : null;
    let resolvedLeadId = lead_id ? Number(lead_id) : null;

    if (!resolvedClientId && resolvedLeadId) {
      const lead = await queryOne('SELECT * FROM leads WHERE id = $1', [resolvedLeadId]);
      if (lead) {
        const existingClient = await queryOne('SELECT id FROM clients WHERE lead_id = $1', [resolvedLeadId]);
        if (existingClient) {
          resolvedClientId = existingClient.id;
        } else {
          const insertedClient = await queryOne(
            `INSERT INTO clients (lead_id, company_name, contact_name, phone, email, current_website, referred_by_id, negotiated_by_id, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'em_negociacao')
             RETURNING id`,
            [
              lead.id,
              lead.company_name,
              lead.contact_name,
              lead.phone,
              lead.email,
              lead.current_website,
              lead.owner_id,
              req.user.id,
            ]
          );
          resolvedClientId = insertedClient.id;
        }
      }
    } else if (resolvedClientId && !resolvedLeadId) {
      const c = await queryOne('SELECT lead_id FROM clients WHERE id = $1', [resolvedClientId]);
      if (c) resolvedLeadId = c.lead_id;
    }

    const closedById = safeStatus === 'fechado' ? req.user.id : null;
    const closedAt = safeStatus === 'fechado' ? new Date().toISOString() : null;

    const contract = await queryOne(
      `INSERT INTO contracts (client_id, lead_id, title, value, status, owner_id, closed_by_id, closed_at, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        resolvedClientId,
        resolvedLeadId,
        String(title).trim(),
        Number(value || 0),
        safeStatus,
        req.user.id,
        closedById,
        closedAt,
        String(notes || '').trim(),
      ]
    );

    if (safeStatus === 'fechado') {
      if (resolvedClientId) {
        await query(`UPDATE clients SET status = 'ativo', closed_by_id = $1, updated_at = NOW() WHERE id = $2`, [
          req.user.id,
          resolvedClientId,
        ]);
      }
      if (resolvedLeadId) {
        await query(`UPDATE leads SET stage = 'fechado', updated_at = NOW() WHERE id = $1`, [resolvedLeadId]);
        await query(
          `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, 'contrato', $3)`,
          [resolvedLeadId, req.user.id, `Contrato fechado: ${title} (R$ ${Number(value || 0).toFixed(2)}).`]
        );
      }
      await logActivity(
        req.user.id,
        'contract_closed',
        `Fechou contrato "${title}" no valor de R$ ${Number(value || 0).toFixed(2)}.`,
        'contract',
        contract.id
      );
    } else if (resolvedLeadId) {
      await query(
        `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, 'proposta', $3)`,
        [resolvedLeadId, req.user.id, `Registrou ${safeStatus}: ${title} (R$ ${Number(value || 0).toFixed(2)}).`]
      );
    }

    res.status(201).json({ contract });
  })
);

router.patch(
  '/contracts/:id/status',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};
    if (!['proposta', 'enviado', 'fechado', 'perdido'].includes(status)) {
      return res.status(400).json({ error: 'Status de contrato inválido.' });
    }
    const ct = await queryOne('SELECT * FROM contracts WHERE id = $1', [id]);
    if (!ct) return res.status(404).json({ error: 'Contrato não encontrado.' });

    const closedById = status === 'fechado' ? req.user.id : ct.closed_by_id;
    const closedAt = status === 'fechado' ? new Date().toISOString() : ct.closed_at;

    const updated = await queryOne(
      `UPDATE contracts SET status = $1, closed_by_id = $2, closed_at = $3, updated_at = NOW()
       WHERE id = $4 RETURNING *`,
      [status, closedById, closedAt, id]
    );

    if (status === 'fechado') {
      if (ct.client_id) {
        await query(`UPDATE clients SET status = 'ativo', closed_by_id = $1, updated_at = NOW() WHERE id = $2`, [
          req.user.id,
          ct.client_id,
        ]);
      }
      if (ct.lead_id) {
        await query(`UPDATE leads SET stage = 'fechado', updated_at = NOW() WHERE id = $1`, [ct.lead_id]);
        await query(
          `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, 'contrato', $3)`,
          [ct.lead_id, req.user.id, `Venda marcada como fechada: ${ct.title}.`]
        );
      }
      await logActivity(req.user.id, 'contract_closed', `Marcou contrato "${ct.title}" como fechado.`, 'contract', id);
    } else if (status === 'perdido') {
      if (ct.client_id) {
        await query(`UPDATE clients SET status = 'perdido', updated_at = NOW() WHERE id = $1`, [ct.client_id]);
      }
      if (ct.lead_id) {
        await query(`UPDATE leads SET stage = 'perdido', updated_at = NOW() WHERE id = $1`, [ct.lead_id]);
        await query(
          `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, 'status', $3)`,
          [ct.lead_id, req.user.id, `Negociação marcada como perdida: ${ct.title}.`]
        );
      }
    }

    res.json({ contract: updated });
  })
);

export default router;
