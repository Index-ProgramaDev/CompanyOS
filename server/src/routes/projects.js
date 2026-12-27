import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import { query, queryAll, queryOne, logActivity } from '../db.js';
import { requireAuth, requireSector, requireAdmin, asyncHandler } from '../auth.js';

const router = express.Router();

// Salva em memória e persiste em BYTEA no PostgreSQL (funciona 100% na Vercel serverless)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
});

const VALID_STATUS = ['fila', 'desenvolvimento', 'revisao', 'concluido'];
const VALID_PRIORITY = ['baixa', 'media', 'alta'];
const VALID_COMPLEXITY = ['simples', 'media', 'alta'];

router.use(requireAuth);
router.use(requireSector('admin', 'production'));

function canAccessProject(user, project) {
  if (!project) return false;
  if (user.sector === 'admin') return true;
  return Number(project.responsible_id) === Number(user.id);
}

async function getProjectRow(id) {
  return queryOne(
    `SELECT p.*,
            u.name AS responsible_name,
            u.avatar_color AS responsible_color,
            u.role_title AS responsible_role,
            c.company_name AS linked_client_name,
            (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id) AS tasks_total,
            (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id AND t.is_completed = TRUE) AS tasks_completed,
            (SELECT COUNT(*)::int FROM project_files f WHERE f.project_id = p.id) AS files_count,
            (SELECT COUNT(*)::int FROM project_comments cm WHERE cm.project_id = p.id) AS comments_count
     FROM projects p
     LEFT JOIN users u ON u.id = p.responsible_id
     LEFT JOIN clients c ON c.id = p.client_id
     WHERE p.id = $1`,
    [id]
  );
}

async function recalculateProjectProgress(projectId) {
  const stats = await queryOne(
    `SELECT COUNT(*)::int AS total,
            COALESCE(SUM(CASE WHEN is_completed = TRUE THEN 1 ELSE 0 END), 0)::int AS done
     FROM project_tasks WHERE project_id = $1`,
    [projectId]
  );
  if (stats && stats.total > 0) {
    const pct = Math.round((stats.done / stats.total) * 100);
    await query(
      `UPDATE projects SET progress = $1, updated_at = NOW() WHERE id = $2 AND status != 'concluido'`,
      [pct, projectId]
    );
  }
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status, responsible_id, priority } = req.query;
    const where = [];
    const params = [];

    if (req.user.sector === 'production') {
      params.push(req.user.id);
      where.push(`p.responsible_id = $${params.length}`);
    } else if (responsible_id) {
      params.push(Number(responsible_id));
      where.push(`p.responsible_id = $${params.length}`);
    }

    if (status && VALID_STATUS.includes(status)) {
      params.push(status);
      where.push(`p.status = $${params.length}`);
    }

    if (priority && VALID_PRIORITY.includes(priority)) {
      params.push(priority);
      where.push(`p.priority = $${params.length}`);
    }

    const projects = await queryAll(
      `SELECT p.*,
              u.name AS responsible_name,
              u.avatar_color AS responsible_color,
              u.role_title AS responsible_role,
              c.company_name AS linked_client_name,
              (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id) AS tasks_total,
              (SELECT COUNT(*)::int FROM project_tasks t WHERE t.project_id = p.id AND t.is_completed = TRUE) AS tasks_completed,
              (SELECT COUNT(*)::int FROM project_files f WHERE f.project_id = p.id) AS files_count,
              (SELECT COUNT(*)::int FROM project_comments cm WHERE cm.project_id = p.id) AS comments_count
       FROM projects p
       LEFT JOIN users u ON u.id = p.responsible_id
       LEFT JOIN clients c ON c.id = p.client_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY
         CASE p.priority WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END,
         COALESCE(p.due_date, DATE '9999-12-31') ASC,
         p.id DESC`,
      params
    );

    res.json({ projects });
  })
);

router.get(
  '/workload',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const devs = await queryAll(
      `SELECT id, name, email, role_title, weekly_capacity_hours, avatar_color, status
       FROM users WHERE sector = 'production' ORDER BY name ASC`
    );

    const todayStr = new Date().toISOString().slice(0, 10);
    const complexityWeight = { simples: 0.9, media: 1.0, alta: 1.15 };

    const workload = [];
    for (const dev of devs) {
      const activeProjects = await queryAll(
        `SELECT id, name, client_name, status, priority, complexity, estimated_hours, due_date, progress
         FROM projects
         WHERE responsible_id = $1 AND status != 'concluido'
         ORDER BY COALESCE(due_date, DATE '9999-12-31') ASC`,
        [dev.id]
      );

      const completedRow = await queryOne(
        `SELECT COUNT(*)::int AS count FROM projects WHERE responsible_id = $1 AND status = 'concluido'`,
        [dev.id]
      );

      const estimatedHours = activeProjects.reduce((sum, p) => sum + Number(p.estimated_hours || 0), 0);
      const weightedHours = activeProjects.reduce((sum, p) => {
        const w = complexityWeight[p.complexity] || 1;
        return sum + Number(p.estimated_hours || 0) * w;
      }, 0);
      const overdueCount = activeProjects.filter(
        (p) => p.due_date && String(p.due_date).slice(0, 10) < todayStr
      ).length;
      const capacity = Number(dev.weekly_capacity_hours || 36);
      const utilizationPct = capacity > 0 ? Math.min(100, Math.round((weightedHours / capacity) * 100)) : 0;

      workload.push({
        ...dev,
        weekly_capacity_hours: capacity,
        active_projects_count: activeProjects.length,
        completed_projects_count: completedRow?.count || 0,
        estimated_hours: Math.round(estimatedHours * 10) / 10,
        weighted_hours: Math.round(weightedHours * 10) / 10,
        overdue_count: overdueCount,
        utilization_pct: utilizationPct,
        overload_status:
          utilizationPct >= 85 || overdueCount >= 2
            ? 'sobrecarregado'
            : utilizationPct >= 65
            ? 'atencao'
            : 'disponivel',
        projects: activeProjects,
      });
    }

    res.json({ workload });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const project = await getProjectRow(id);
    if (!project) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, project)) {
      return res.status(403).json({ error: 'Você só pode visualizar projetos atribuídos a você.' });
    }

    const tasks = await queryAll(
      `SELECT t.*, u.name AS assigned_to_name
       FROM project_tasks t
       LEFT JOIN users u ON u.id = t.assigned_to_id
       WHERE t.project_id = $1
       ORDER BY t.is_completed ASC, t.id ASC`,
      [id]
    );

    const comments = await queryAll(
      `SELECT cm.*, u.name AS user_name, u.sector AS user_sector, u.avatar_color AS user_color
       FROM project_comments cm
       LEFT JOIN users u ON u.id = cm.user_id
       WHERE cm.project_id = $1
       ORDER BY cm.created_at DESC, cm.id DESC`,
      [id]
    );

    const files = await queryAll(
      `SELECT f.id, f.project_id, f.original_name, f.mime_type, f.size_bytes, f.created_at,
              u.name AS uploaded_by_name
       FROM project_files f
       LEFT JOIN users u ON u.id = f.uploaded_by_id
       WHERE f.project_id = $1
       ORDER BY f.created_at DESC`,
      [id]
    );

    res.json({ project, tasks, comments, files });
  })
);

router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const {
      client_id, contract_id, client_name, client_contact, name, briefing, scope,
      responsible_id, start_date, due_date, priority, status, estimated_hours, complexity,
      initial_tasks,
    } = req.body || {};

    if (!name || !client_name) {
      return res.status(400).json({ error: 'Informe o nome do projeto e o cliente.' });
    }

    const safeStatus = VALID_STATUS.includes(status) ? status : 'fila';
    const safePriority = VALID_PRIORITY.includes(priority) ? priority : 'media';
    const safeComplexity = VALID_COMPLEXITY.includes(complexity) ? complexity : 'media';
    const progress = safeStatus === 'concluido' ? 100 : 0;

    const inserted = await queryOne(
      `INSERT INTO projects (
        client_id, contract_id, client_name, client_contact, name, briefing, scope,
        responsible_id, start_date, due_date, priority, status, estimated_hours, complexity, progress
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      RETURNING id`,
      [
        client_id ? Number(client_id) : null,
        contract_id ? Number(contract_id) : null,
        String(client_name).trim(),
        String(client_contact || '').trim(),
        String(name).trim(),
        String(briefing || '').trim(),
        String(scope || '').trim(),
        responsible_id ? Number(responsible_id) : null,
        start_date || new Date().toISOString().slice(0, 10),
        due_date || null,
        safePriority,
        safeStatus,
        Number(estimated_hours || 8),
        safeComplexity,
        progress,
      ]
    );

    if (Array.isArray(initial_tasks) && initial_tasks.length) {
      for (const title of initial_tasks) {
        if (String(title).trim()) {
          await query(
            `INSERT INTO project_tasks (project_id, title, assigned_to_id) VALUES ($1, $2, $3)`,
            [inserted.id, String(title).trim(), responsible_id ? Number(responsible_id) : null]
          );
        }
      }
    }

    await logActivity(req.user.id, 'project_created', `Criou o projeto "${name}" para ${client_name}.`, 'project', inserted.id);
    res.status(201).json({ project: await getProjectRow(inserted.id) });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, existing)) {
      return res.status(403).json({ error: 'Sem permissão para editar este projeto.' });
    }

    const body = req.body || {};
    const isAdmin = req.user.sector === 'admin';

    const nextStatus = body.status && VALID_STATUS.includes(body.status) ? body.status : existing.status;
    const nextPriority = isAdmin && body.priority && VALID_PRIORITY.includes(body.priority) ? body.priority : existing.priority;
    const nextComplexity = isAdmin && body.complexity && VALID_COMPLEXITY.includes(body.complexity) ? body.complexity : existing.complexity;
    const nextResponsible = isAdmin && body.responsible_id !== undefined
      ? (body.responsible_id ? Number(body.responsible_id) : null)
      : existing.responsible_id;

    let nextProgress = body.progress !== undefined ? Math.max(0, Math.min(100, Number(body.progress))) : existing.progress;
    if (nextStatus === 'concluido') nextProgress = 100;

    const completedAt =
      nextStatus === 'concluido' && !existing.completed_at
        ? new Date().toISOString()
        : nextStatus !== 'concluido'
        ? null
        : existing.completed_at;

    await query(
      `UPDATE projects
       SET name=$1, client_name=$2, client_contact=$3, briefing=$4, scope=$5,
           responsible_id=$6, start_date=$7, due_date=$8, priority=$9, status=$10,
           estimated_hours=$11, complexity=$12, progress=$13, completed_at=$14, updated_at=NOW()
       WHERE id=$15`,
      [
        isAdmin && body.name !== undefined ? String(body.name).trim() : existing.name,
        isAdmin && body.client_name !== undefined ? String(body.client_name).trim() : existing.client_name,
        isAdmin && body.client_contact !== undefined ? String(body.client_contact).trim() : existing.client_contact,
        isAdmin && body.briefing !== undefined ? String(body.briefing).trim() : existing.briefing,
        isAdmin && body.scope !== undefined ? String(body.scope).trim() : existing.scope,
        nextResponsible,
        isAdmin && body.start_date !== undefined ? body.start_date || null : existing.start_date,
        isAdmin && body.due_date !== undefined ? body.due_date || null : existing.due_date,
        nextPriority,
        nextStatus,
        isAdmin && body.estimated_hours !== undefined ? Number(body.estimated_hours || 8) : existing.estimated_hours,
        nextComplexity,
        nextProgress,
        completedAt,
        id,
      ]
    );

    if (nextStatus !== existing.status || Number(nextResponsible) !== Number(existing.responsible_id)) {
      await logActivity(req.user.id, 'project_updated', `Atualizou o projeto "${existing.name}" (status: ${nextStatus}).`, 'project', id);
    }

    res.json({ project: await getProjectRow(id) });
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { status, progress } = req.body || {};
    if (!VALID_STATUS.includes(status)) return res.status(400).json({ error: 'Status de projeto inválido.' });

    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, existing)) return res.status(403).json({ error: 'Sem permissão para atualizar este projeto.' });

    const nextProgress =
      status === 'concluido'
        ? 100
        : progress !== undefined
        ? Math.max(0, Math.min(100, Number(progress)))
        : existing.progress;
    const completedAt = status === 'concluido' ? existing.completed_at || new Date().toISOString() : null;

    await query(
      `UPDATE projects SET status = $1, progress = $2, completed_at = $3, updated_at = NOW() WHERE id = $4`,
      [status, nextProgress, completedAt, id]
    );

    await logActivity(req.user.id, 'project_stage', `Moveu "${existing.name}" para ${status}.`, 'project', id);
    res.json({ project: await getProjectRow(id) });
  })
);

router.post(
  '/:id/tasks',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { title, due_date } = req.body || {};
    if (!title || !String(title).trim()) return res.status(400).json({ error: 'Informe o título da etapa.' });
    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, existing)) return res.status(403).json({ error: 'Sem permissão neste projeto.' });

    const task = await queryOne(
      `INSERT INTO project_tasks (project_id, title, assigned_to_id, due_date)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, String(title).trim(), existing.responsible_id, due_date || null]
    );
    await recalculateProjectProgress(id);
    res.status(201).json({ task, project: await getProjectRow(id) });
  })
);

router.patch(
  '/:id/tasks/:taskId',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const taskId = Number(req.params.taskId);
    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, existing)) return res.status(403).json({ error: 'Sem permissão neste projeto.' });

    const task = await queryOne('SELECT * FROM project_tasks WHERE id = $1 AND project_id = $2', [taskId, id]);
    if (!task) return res.status(404).json({ error: 'Etapa não encontrada.' });

    const completed = Boolean(req.body.is_completed);
    const completedAt = completed ? new Date().toISOString() : null;
    const updatedTask = await queryOne(
      `UPDATE project_tasks SET is_completed = $1, completed_at = $2 WHERE id = $3 RETURNING *`,
      [completed, completedAt, taskId]
    );

    await recalculateProjectProgress(id);
    await logActivity(
      req.user.id,
      'task_toggle',
      `${completed ? 'Concluiu' : 'Reabriu'} a etapa "${task.title}" em ${existing.name}.`,
      'project',
      id
    );
    res.json({ task: updatedTask, project: await getProjectRow(id) });
  })
);

router.post(
  '/:id/comments',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { content } = req.body || {};
    if (!content || !String(content).trim()) return res.status(400).json({ error: 'Escreva um comentário.' });
    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, existing)) return res.status(403).json({ error: 'Sem permissão neste projeto.' });

    const inserted = await queryOne(
      `INSERT INTO project_comments (project_id, user_id, content) VALUES ($1, $2, $3) RETURNING id`,
      [id, req.user.id, String(content).trim()]
    );
    const comment = await queryOne(
      `SELECT cm.*, u.name AS user_name, u.sector AS user_sector, u.avatar_color AS user_color
       FROM project_comments cm LEFT JOIN users u ON u.id = cm.user_id WHERE cm.id = $1`,
      [inserted.id]
    );

    await logActivity(req.user.id, 'project_comment', `Comentou no projeto "${existing.name}".`, 'project', id);
    res.status(201).json({ comment });
  })
);

router.post(
  '/:id/files',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, existing)) return res.status(403).json({ error: 'Sem permissão neste projeto.' });
    if (!req.file) return res.status(400).json({ error: 'Selecione um arquivo para enviar (máx. 4 MB).' });

    const ext = path.extname(req.file.originalname || '').slice(0, 12);
    const storedName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;

    const inserted = await queryOne(
      `INSERT INTO project_files (project_id, uploaded_by_id, original_name, stored_name, mime_type, size_bytes, file_data)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id`,
      [
        id,
        req.user.id,
        req.file.originalname,
        storedName,
        req.file.mimetype || 'application/octet-stream',
        req.file.size,
        req.file.buffer,
      ]
    );

    const fileRecord = await queryOne(
      `SELECT f.id, f.project_id, f.original_name, f.mime_type, f.size_bytes, f.created_at, u.name AS uploaded_by_name
       FROM project_files f LEFT JOIN users u ON u.id = f.uploaded_by_id WHERE f.id = $1`,
      [inserted.id]
    );

    await logActivity(req.user.id, 'project_file', `Anexou "${req.file.originalname}" em ${existing.name}.`, 'project', id);
    res.status(201).json({ file: fileRecord });
  })
);

router.get(
  '/:id/files/:fileId/download',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const fileId = Number(req.params.fileId);
    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, existing)) return res.status(403).json({ error: 'Sem permissão neste projeto.' });

    const file = await queryOne(
      'SELECT original_name, mime_type, file_data FROM project_files WHERE id = $1 AND project_id = $2',
      [fileId, id]
    );
    if (!file || !file.file_data) return res.status(404).json({ error: 'Arquivo não encontrado.' });

    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.original_name)}"`);
    res.send(file.file_data);
  })
);

router.delete(
  '/:id/files/:fileId',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const fileId = Number(req.params.fileId);
    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (!canAccessProject(req.user, existing)) return res.status(403).json({ error: 'Sem permissão neste projeto.' });

    const deleted = await queryOne(
      'DELETE FROM project_files WHERE id = $1 AND project_id = $2 RETURNING id',
      [fileId, id]
    );
    if (!deleted) return res.status(404).json({ error: 'Arquivo não encontrado.' });
    res.json({ ok: true });
  })
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM projects WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Projeto não encontrado.' });
    await query('DELETE FROM projects WHERE id = $1', [id]);
    await logActivity(req.user.id, 'project_deleted', `Removeu o projeto "${existing.name}".`, 'project', id);
    res.json({ ok: true });
  })
);

export default router;
