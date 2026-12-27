import express from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { query, queryAll, queryOne, logActivity } from '../db.js';
import { requireAuth, requireSector, requireAdmin, asyncHandler } from '../auth.js';

const router = express.Router();
const uploadMemory = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const VALID_STAGES = ['novo', 'em_abordagem', 'interessado', 'reuniao_agendada', 'encaminhado', 'fechado', 'perdido'];
const VALID_INTEREST = ['baixo', 'medio', 'alto', 'muito_alto'];

router.use(requireAuth);
router.use(requireSector('admin', 'marketing'));

function canAccessLead(user, lead) {
  if (!lead) return false;
  if (user.sector === 'admin') return true;
  return Number(lead.owner_id) === Number(user.id);
}

async function getLeadWithRelations(id) {
  return queryOne(
    `SELECT l.*,
            o.name AS owner_name, o.avatar_color AS owner_color,
            dt.name AS delegated_to_name,
            dbu.name AS delegated_by_name,
            (SELECT COUNT(*)::int FROM lead_interactions li WHERE li.lead_id = l.id) AS interactions_count
     FROM leads l
     LEFT JOIN users o ON o.id = l.owner_id
     LEFT JOIN users dt ON dt.id = l.delegated_to_id
     LEFT JOIN users dbu ON dbu.id = l.delegated_by_id
     WHERE l.id = $1`,
    [id]
  );
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { stage, owner_id, search } = req.query;
    const where = [];
    const params = [];

    if (req.user.sector === 'marketing') {
      params.push(req.user.id);
      where.push(`l.owner_id = $${params.length}`);
    } else if (owner_id) {
      if (owner_id === 'unassigned') {
        where.push('l.owner_id IS NULL');
      } else {
        params.push(Number(owner_id));
        where.push(`l.owner_id = $${params.length}`);
      }
    }

    if (stage && VALID_STAGES.includes(stage)) {
      params.push(stage);
      where.push(`l.stage = $${params.length}`);
    }

    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      const idx = params.length;
      where.push(
        `(l.company_name ILIKE $${idx} OR l.contact_name ILIKE $${idx} OR l.email ILIKE $${idx} OR l.service_type ILIKE $${idx})`
      );
    }

    const leads = await queryAll(
      `SELECT l.*,
              o.name AS owner_name, o.avatar_color AS owner_color,
              dt.name AS delegated_to_name,
              dbu.name AS delegated_by_name,
              (SELECT COUNT(*)::int FROM lead_interactions li WHERE li.lead_id = l.id) AS interactions_count
       FROM leads l
       LEFT JOIN users o ON o.id = l.owner_id
       LEFT JOIN users dt ON dt.id = l.delegated_to_id
       LEFT JOIN users dbu ON dbu.id = l.delegated_by_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY l.updated_at DESC, l.id DESC`,
      params
    );
    res.json({ leads });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const lead = await getLeadWithRelations(id);
    if (!lead) return res.status(404).json({ error: 'Lead não encontrado.' });
    if (!canAccessLead(req.user, lead)) {
      return res.status(403).json({ error: 'Você só pode acessar os seus próprios leads.' });
    }

    const interactions = await queryAll(
      `SELECT li.*, u.name AS user_name, u.sector AS user_sector, u.avatar_color AS user_color
       FROM lead_interactions li
       LEFT JOIN users u ON u.id = li.user_id
       WHERE li.lead_id = $1
       ORDER BY li.created_at DESC, li.id DESC`,
      [id]
    );

    const contracts = await queryAll(
      `SELECT c.*, u.name AS owner_name
       FROM contracts c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE c.lead_id = $1
       ORDER BY c.created_at DESC`,
      [id]
    );

    res.json({ lead, interactions, contracts });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    if (req.user.sector === 'marketing' && req.user.permissions?.create_own_lead === false) {
      return res.status(403).json({ error: 'Sua conta não possui permissão para cadastrar leads.' });
    }
    const {
      company_name, contact_name, phone, email, current_website, service_type,
      interest_level, stage, meeting_date, next_action, notes, estimated_value, owner_id,
    } = req.body || {};

    if (!company_name || !contact_name) {
      return res.status(400).json({ error: 'Nome da empresa e nome do contato são obrigatórios.' });
    }

    const finalOwnerId = req.user.sector === 'admin'
      ? (owner_id ? Number(owner_id) : req.user.id)
      : req.user.id;
    const finalStage = VALID_STAGES.includes(stage) ? stage : 'novo';
    const finalInterest = VALID_INTEREST.includes(interest_level) ? interest_level : 'medio';

    const inserted = await queryOne(
      `INSERT INTO leads (
        company_name, contact_name, phone, email, current_website, service_type,
        interest_level, stage, origin, owner_id, meeting_date, next_action, notes, estimated_value
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'manual',$9,$10,$11,$12,$13)
      RETURNING id`,
      [
        String(company_name).trim(),
        String(contact_name).trim(),
        String(phone || '').trim(),
        String(email || '').trim(),
        String(current_website || '').trim(),
        String(service_type || '').trim(),
        finalInterest,
        finalStage,
        finalOwnerId,
        meeting_date || null,
        String(next_action || '').trim(),
        String(notes || '').trim(),
        Number(estimated_value || 0),
      ]
    );

    const created = await getLeadWithRelations(inserted.id);
    await query(
      `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, 'nota', $3)`,
      [created.id, req.user.id, 'Lead cadastrado na plataforma.']
    );

    await logActivity(req.user.id, 'lead_created', `Cadastrou o lead ${created.company_name}.`, 'lead', created.id);
    res.status(201).json({ lead: created });
  })
);

router.post(
  '/import',
  requireAdmin,
  uploadMemory.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Envie uma planilha CSV ou XLSX.' });

    const { assign_mode = 'round_robin', target_owner_ids } = req.body || {};
    let poolIds = [];
    if (target_owner_ids) {
      try {
        const parsed = JSON.parse(target_owner_ids);
        if (Array.isArray(parsed)) poolIds = parsed.map(Number).filter(Boolean);
      } catch {
        poolIds = String(target_owner_ids).split(',').map(Number).filter(Boolean);
      }
    }
    if (assign_mode === 'round_robin' && poolIds.length === 0) {
      const mktRows = await queryAll(
        `SELECT id FROM users WHERE sector = 'marketing' AND status = 'active' ORDER BY id ASC`
      );
      poolIds = mktRows.map((u) => Number(u.id));
    }

    let rows = [];
    try {
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) return res.status(400).json({ error: 'A planilha enviada está vazia.' });
      rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
    } catch {
      return res.status(400).json({ error: 'Não foi possível ler a planilha. Verifique o formato CSV/XLSX.' });
    }

    if (!rows.length) return res.status(400).json({ error: 'Nenhum registro encontrado na planilha.' });

    const pick = (obj, keys) => {
      const lowerMap = {};
      for (const [k, v] of Object.entries(obj)) {
        lowerMap[String(k).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')] = v;
      }
      for (const key of keys) {
        const norm = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (lowerMap[norm] !== undefined && String(lowerMap[norm]).trim() !== '') {
          return String(lowerMap[norm]).trim();
        }
      }
      return '';
    };

    let imported = 0;
    let skipped = 0;

    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      const company = pick(row, ['empresa', 'nome da empresa', 'company', 'company_name', 'razao social', 'cliente']);
      const contact = pick(row, ['contato', 'nome do contato', 'nome', 'contact', 'contact_name', 'responsavel']);
      if (!company && !contact) {
        skipped++;
        continue;
      }
      const phone = pick(row, ['telefone', 'phone', 'whatsapp', 'celular', 'tel']);
      const email = pick(row, ['email', 'e-mail', 'mail']);
      const website = pick(row, ['site', 'site atual', 'website', 'url']);
      const service = pick(row, ['servico', 'tipo de servico', 'service', 'service_type', 'produto']);
      const interestRaw = pick(row, ['interesse', 'nivel de interesse', 'interest']).toLowerCase();
      const interest = interestRaw.includes('muito')
        ? 'muito_alto'
        : interestRaw.includes('alto')
        ? 'alto'
        : interestRaw.includes('baix')
        ? 'baixo'
        : 'medio';
      const nextAction = pick(row, ['proxima acao', 'next_action', 'acao']);
      const notes = pick(row, ['observacoes', 'obs', 'notas', 'notes']);
      const valueRaw = pick(row, ['valor', 'valor estimado', 'estimated_value', 'orcamento'])
        .replace(/[^\d.,-]/g, '')
        .replace(',', '.');
      const estimatedValue = Number(valueRaw) || 0;

      let ownerId = null;
      if (assign_mode === 'specific' && poolIds.length > 0) ownerId = poolIds[0];
      else if (assign_mode === 'round_robin' && poolIds.length > 0) ownerId = poolIds[idx % poolIds.length];

      await query(
        `INSERT INTO leads (
          company_name, contact_name, phone, email, current_website, service_type,
          interest_level, stage, origin, owner_id, next_action, notes, estimated_value
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,'novo','import',$8,$9,$10,$11)`,
        [
          company || contact,
          contact || company,
          phone,
          email,
          website,
          service,
          interest,
          ownerId,
          nextAction || 'Realizar primeiro contato',
          notes,
          estimatedValue,
        ]
      );
      imported++;
    }

    await logActivity(req.user.id, 'leads_imported', `Importou ${imported} leads via planilha (${req.file.originalname}).`, 'lead', null);
    res.json({ imported, skipped, total: rows.length });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM leads WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Lead não encontrado.' });
    if (!canAccessLead(req.user, existing)) {
      return res.status(403).json({ error: 'Você só pode editar os seus próprios leads.' });
    }

    const {
      company_name, contact_name, phone, email, current_website, service_type,
      interest_level, stage, meeting_date, next_action, notes, estimated_value, owner_id,
    } = req.body || {};

    let nextOwnerId = existing.owner_id;
    if (req.user.sector === 'admin' && owner_id !== undefined) {
      nextOwnerId = owner_id ? Number(owner_id) : null;
    }

    let nextStage = existing.stage;
    if (stage && VALID_STAGES.includes(stage)) {
      if (req.user.sector === 'marketing' && ['fechado', 'perdido'].includes(stage)) {
        return res.status(403).json({ error: 'Somente o administrador pode marcar vendas como fechadas ou perdidas.' });
      }
      nextStage = stage;
    }

    const nextInterest =
      interest_level && VALID_INTEREST.includes(interest_level) ? interest_level : existing.interest_level;

    await query(
      `UPDATE leads
       SET company_name=$1, contact_name=$2, phone=$3, email=$4, current_website=$5,
           service_type=$6, interest_level=$7, stage=$8, owner_id=$9, meeting_date=$10,
           next_action=$11, notes=$12, estimated_value=$13, updated_at=NOW()
       WHERE id=$14`,
      [
        company_name !== undefined ? String(company_name).trim() : existing.company_name,
        contact_name !== undefined ? String(contact_name).trim() : existing.contact_name,
        phone !== undefined ? String(phone).trim() : existing.phone,
        email !== undefined ? String(email).trim() : existing.email,
        current_website !== undefined ? String(current_website).trim() : existing.current_website,
        service_type !== undefined ? String(service_type).trim() : existing.service_type,
        nextInterest,
        nextStage,
        nextOwnerId,
        meeting_date !== undefined ? meeting_date || null : existing.meeting_date,
        next_action !== undefined ? String(next_action).trim() : existing.next_action,
        notes !== undefined ? String(notes).trim() : existing.notes,
        estimated_value !== undefined ? Number(estimated_value || 0) : existing.estimated_value,
        id,
      ]
    );

    if (nextStage !== existing.stage) {
      await query(
        `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, 'status', $3)`,
        [id, req.user.id, `Moveu o lead de "${existing.stage}" para "${nextStage}".`]
      );
      await logActivity(req.user.id, 'lead_stage', `Atualizou etapa de ${existing.company_name} para ${nextStage}.`, 'lead', id);
    }

    res.json({ lead: await getLeadWithRelations(id) });
  })
);

router.patch(
  '/:id/stage',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { stage } = req.body || {};
    if (!VALID_STAGES.includes(stage)) return res.status(400).json({ error: 'Etapa inválida.' });

    const existing = await queryOne('SELECT * FROM leads WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Lead não encontrado.' });
    if (!canAccessLead(req.user, existing)) return res.status(403).json({ error: 'Sem permissão para alterar este lead.' });
    if (req.user.sector === 'marketing' && ['fechado', 'perdido'].includes(stage)) {
      return res.status(403).json({ error: 'Somente o administrador pode fechar ou perder uma venda.' });
    }

    await query(`UPDATE leads SET stage = $1, updated_at = NOW() WHERE id = $2`, [stage, id]);
    await query(
      `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, 'status', $3)`,
      [id, req.user.id, `Etapa alterada para "${stage}".`]
    );
    await logActivity(req.user.id, 'lead_stage', `Moveu ${existing.company_name} para ${stage}.`, 'lead', id);

    res.json({ lead: await getLeadWithRelations(id) });
  })
);

router.post(
  '/:id/forward',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { note, target_admin_id } = req.body || {};
    const existing = await queryOne('SELECT * FROM leads WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Lead não encontrado.' });
    if (!canAccessLead(req.user, existing)) return res.status(403).json({ error: 'Sem permissão para encaminhar este lead.' });

    let adminId = null;
    if (req.user.sector === 'admin') {
      adminId = target_admin_id ? Number(target_admin_id) : req.user.id;
    } else {
      const adminRow = await queryOne(
        `SELECT id FROM users WHERE sector = 'admin' AND status = 'active' ORDER BY id ASC LIMIT 1`
      );
      if (!adminRow) return res.status(400).json({ error: 'Nenhum administrador ativo encontrado.' });
      adminId = adminRow.id;
    }

    const delegationNote = String(note || '').trim() || 'Cliente encaminhado para negociação comercial.';

    await query(
      `UPDATE leads
       SET stage = CASE WHEN stage IN ('fechado', 'perdido') THEN stage ELSE 'encaminhado' END,
           delegated_to_id = $1,
           delegated_by_id = $2,
           delegated_at = NOW(),
           delegation_note = $3,
           updated_at = NOW()
       WHERE id = $4`,
      [adminId, req.user.id, delegationNote, id]
    );

    const existingClient = await queryOne('SELECT id FROM clients WHERE lead_id = $1', [id]);
    if (!existingClient) {
      await query(
        `INSERT INTO clients (lead_id, company_name, contact_name, phone, email, current_website, referred_by_id, negotiated_by_id, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'em_negociacao')`,
        [
          id,
          existing.company_name,
          existing.contact_name,
          existing.phone,
          existing.email,
          existing.current_website,
          req.user.sector === 'marketing' ? req.user.id : existing.owner_id || req.user.id,
          adminId,
        ]
      );
    } else {
      await query(`UPDATE clients SET negotiated_by_id = $1, updated_at = NOW() WHERE id = $2`, [
        adminId,
        existingClient.id,
      ]);
    }

    await query(
      `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, 'encaminhamento', $3)`,
      [id, req.user.id, `Encaminhado ao comercial/Admin: ${delegationNote}`]
    );
    await logActivity(req.user.id, 'lead_delegated', `Encaminhou ${existing.company_name} ao administrador.`, 'lead', id);

    res.json({ lead: await getLeadWithRelations(id) });
  })
);

router.post(
  '/:id/interactions',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { type = 'nota', content } = req.body || {};
    if (!content || !String(content).trim()) return res.status(400).json({ error: 'Descreva a interação.' });

    const existing = await queryOne('SELECT * FROM leads WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Lead não encontrado.' });
    if (!canAccessLead(req.user, existing)) return res.status(403).json({ error: 'Sem permissão neste lead.' });

    const allowedTypes = ['nota', 'ligacao', 'email', 'whatsapp', 'reuniao', 'encaminhamento', 'status', 'proposta', 'contrato'];
    const safeType = allowedTypes.includes(type) ? type : 'nota';

    const inserted = await queryOne(
      `INSERT INTO lead_interactions (lead_id, user_id, type, content) VALUES ($1, $2, $3, $4) RETURNING id`,
      [id, req.user.id, safeType, String(content).trim()]
    );
    await query(`UPDATE leads SET updated_at = NOW() WHERE id = $1`, [id]);

    const interaction = await queryOne(
      `SELECT li.*, u.name AS user_name, u.sector AS user_sector, u.avatar_color AS user_color
       FROM lead_interactions li LEFT JOIN users u ON u.id = li.user_id WHERE li.id = $1`,
      [inserted.id]
    );
    res.status(201).json({ interaction });
  })
);

router.post(
  '/distribute',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { lead_ids, owner_id } = req.body || {};
    if (!Array.isArray(lead_ids) || lead_ids.length === 0) {
      return res.status(400).json({ error: 'Selecione ao menos um lead.' });
    }
    const targetOwnerId = owner_id ? Number(owner_id) : null;
    for (const lid of lead_ids) {
      await query(`UPDATE leads SET owner_id = $1, updated_at = NOW() WHERE id = $2`, [targetOwnerId, Number(lid)]);
    }
    await logActivity(req.user.id, 'leads_distributed', `Distribuiu ${lead_ids.length} lead(s) para membro da equipe.`, 'lead', null);
    res.json({ updated: lead_ids.length });
  })
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM leads WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Lead não encontrado.' });
    await query('DELETE FROM leads WHERE id = $1', [id]);
    await logActivity(req.user.id, 'lead_deleted', `Removeu o lead ${existing.company_name}.`, 'lead', id);
    res.json({ ok: true });
  })
);

export default router;
