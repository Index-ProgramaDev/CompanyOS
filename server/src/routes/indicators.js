import express from 'express';
import { queryAll, queryOne } from '../db.js';
import { requireAuth, requirePermission, asyncHandler } from '../auth.js';

const router = express.Router();

router.use(requireAuth);

router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    if (req.user.sector !== 'admin') {
      return res.status(403).json({ error: 'Dashboard geral restrito ao administrador.' });
    }

    const leadStats = await queryOne(`
      SELECT
        COUNT(*)::int AS total_leads,
        COALESCE(SUM(CASE WHEN origin = 'import' THEN 1 ELSE 0 END), 0)::int AS imported_leads,
        COALESCE(SUM(CASE WHEN stage = 'novo' THEN 1 ELSE 0 END), 0)::int AS stage_novo,
        COALESCE(SUM(CASE WHEN stage = 'em_abordagem' THEN 1 ELSE 0 END), 0)::int AS stage_abordagem,
        COALESCE(SUM(CASE WHEN stage = 'interessado' THEN 1 ELSE 0 END), 0)::int AS stage_interessado,
        COALESCE(SUM(CASE WHEN stage = 'reuniao_agendada' THEN 1 ELSE 0 END), 0)::int AS stage_reuniao,
        COALESCE(SUM(CASE WHEN stage = 'encaminhado' THEN 1 ELSE 0 END), 0)::int AS stage_encaminhado,
        COALESCE(SUM(CASE WHEN stage = 'fechado' THEN 1 ELSE 0 END), 0)::int AS stage_fechado,
        COALESCE(SUM(CASE WHEN stage = 'perdido' THEN 1 ELSE 0 END), 0)::int AS stage_perdido,
        COALESCE(SUM(CASE WHEN stage NOT IN ('fechado', 'perdido') THEN estimated_value ELSE 0 END), 0)::float8 AS pipeline_value
      FROM leads
    `);

    const contractStats = await queryOne(`
      SELECT
        COUNT(*)::int AS total_contracts,
        COALESCE(SUM(CASE WHEN status = 'fechado' THEN 1 ELSE 0 END), 0)::int AS closed_contracts,
        COALESCE(SUM(CASE WHEN status = 'fechado' THEN value ELSE 0 END), 0)::float8 AS total_revenue,
        COALESCE(SUM(CASE WHEN status IN ('proposta', 'enviado') THEN value ELSE 0 END), 0)::float8 AS open_proposals_value
      FROM contracts
    `);

    const projectStats = await queryOne(`
      SELECT
        COUNT(*)::int AS total_projects,
        COALESCE(SUM(CASE WHEN status = 'fila' THEN 1 ELSE 0 END), 0)::int AS queue_projects,
        COALESCE(SUM(CASE WHEN status = 'desenvolvimento' THEN 1 ELSE 0 END), 0)::int AS active_projects,
        COALESCE(SUM(CASE WHEN status = 'revisao' THEN 1 ELSE 0 END), 0)::int AS review_projects,
        COALESCE(SUM(CASE WHEN status = 'concluido' THEN 1 ELSE 0 END), 0)::int AS completed_projects,
        COALESCE(SUM(CASE WHEN status != 'concluido' AND due_date IS NOT NULL AND due_date < CURRENT_DATE THEN 1 ELSE 0 END), 0)::int AS overdue_projects
      FROM projects
    `);

    const onlineTeam = await queryAll(`
      SELECT u.id, u.name, u.sector, u.role_title, u.avatar_color,
             COALESCE((
               SELECT s2.status FROM sessions s2
               WHERE s2.user_id = u.id AND s2.work_date = CURRENT_DATE
               ORDER BY s2.id DESC LIMIT 1
             ), 'offline') AS live_status,
             COALESCE((
               SELECT SUM(s3.total_seconds)::int FROM sessions s3
               WHERE s3.user_id = u.id AND s3.work_date = CURRENT_DATE
             ), 0) AS total_seconds_today,
             COALESCE((
               SELECT SUM(s4.active_seconds)::int FROM sessions s4
               WHERE s4.user_id = u.id AND s4.work_date = CURRENT_DATE
             ), 0) AS active_seconds_today
      FROM users u
      WHERE u.sector != 'admin' AND u.status = 'active'
      ORDER BY u.name ASC
    `);

    const delegatedRecent = await queryAll(`
      SELECT c.id, c.company_name, c.contact_name, c.status,
             l.delegated_at, l.estimated_value, l.service_type,
             rb.name AS referred_by_name
      FROM clients c
      LEFT JOIN leads l ON l.id = c.lead_id
      LEFT JOIN users rb ON rb.id = c.referred_by_id
      ORDER BY COALESCE(l.delegated_at, c.created_at) DESC
      LIMIT 5
    `);

    const recentLogs = await queryAll(`
      SELECT al.*, u.name AS user_name, u.avatar_color AS user_color
      FROM activity_logs al
      LEFT JOIN users u ON u.id = al.user_id
      ORDER BY al.created_at DESC, al.id DESC
      LIMIT 8
    `);

    const devWorkloadRaw = await queryAll(`
      SELECT u.id, u.name, u.avatar_color, u.weekly_capacity_hours::float8 AS weekly_capacity_hours,
             COUNT(p.id)::int AS active_projects,
             COALESCE(SUM(p.estimated_hours), 0)::float8 AS estimated_hours
      FROM users u
      LEFT JOIN projects p ON p.responsible_id = u.id AND p.status != 'concluido'
      WHERE u.sector = 'production' AND u.status = 'active'
      GROUP BY u.id
      ORDER BY estimated_hours DESC
    `);

    const devWorkload = devWorkloadRaw.map((d) => ({
      ...d,
      utilization_pct:
        d.weekly_capacity_hours > 0
          ? Math.min(100, Math.round((d.estimated_hours / d.weekly_capacity_hours) * 100))
          : 0,
    }));

    res.json({
      leads: leadStats,
      contracts: contractStats,
      projects: projectStats,
      online_team: onlineTeam,
      delegated_recent: delegatedRecent,
      recent_logs: recentLogs,
      dev_workload: devWorkload,
    });
  })
);

router.get(
  '/',
  requirePermission('indicators'),
  asyncHandler(async (req, res) => {
    if (req.user.sector === 'admin') {
      const kpis = await queryOne(`
        SELECT
          (SELECT COUNT(*)::int FROM leads) AS total_leads,
          (SELECT COUNT(*)::int FROM leads WHERE origin = 'import') AS leads_imported,
          (SELECT COUNT(*)::int FROM leads WHERE stage != 'novo') AS leads_approached,
          (SELECT COUNT(*)::int FROM leads WHERE stage IN ('interessado', 'reuniao_agendada', 'encaminhado', 'fechado')) AS leads_qualified,
          (SELECT COUNT(*)::int FROM leads WHERE delegated_at IS NOT NULL) AS clients_forwarded,
          (SELECT COUNT(*)::int FROM leads WHERE meeting_date IS NOT NULL AND stage != 'perdido') AS meetings_scheduled,
          (SELECT COUNT(*)::int FROM contracts WHERE status = 'fechado') AS contracts_closed,
          (SELECT COALESCE(SUM(value), 0)::float8 FROM contracts WHERE status = 'fechado') AS revenue,
          (SELECT COUNT(*)::int FROM projects WHERE status IN ('fila', 'desenvolvimento', 'revisao')) AS projects_in_progress,
          (SELECT COUNT(*)::int FROM projects WHERE status != 'concluido' AND due_date IS NOT NULL AND due_date < CURRENT_DATE) AS projects_overdue,
          (SELECT COUNT(*)::int FROM projects WHERE status = 'concluido') AS projects_delivered
      `);

      const marketingPerformance = await queryAll(`
        SELECT u.id, u.name, u.avatar_color,
               COUNT(l.id)::int AS total_leads,
               COALESCE(SUM(CASE WHEN l.stage != 'novo' THEN 1 ELSE 0 END), 0)::int AS approached,
               COALESCE(SUM(CASE WHEN l.stage IN ('interessado', 'reuniao_agendada', 'encaminhado', 'fechado') THEN 1 ELSE 0 END), 0)::int AS qualified,
               COALESCE(SUM(CASE WHEN l.delegated_at IS NOT NULL THEN 1 ELSE 0 END), 0)::int AS forwarded,
               COALESCE(SUM(CASE WHEN l.stage = 'fechado' THEN 1 ELSE 0 END), 0)::int AS closed
        FROM users u
        LEFT JOIN leads l ON l.owner_id = u.id
        WHERE u.sector = 'marketing'
        GROUP BY u.id
        ORDER BY forwarded DESC, total_leads DESC
      `);

      const productionPerformance = await queryAll(`
        SELECT u.id, u.name, u.avatar_color, u.weekly_capacity_hours::float8 AS weekly_capacity_hours,
               COUNT(p.id)::int AS total_projects,
               COALESCE(SUM(CASE WHEN p.status = 'concluido' THEN 1 ELSE 0 END), 0)::int AS delivered,
               COALESCE(SUM(CASE WHEN p.status != 'concluido' THEN 1 ELSE 0 END), 0)::int AS active,
               COALESCE(SUM(CASE WHEN p.status != 'concluido' AND p.due_date IS NOT NULL AND p.due_date < CURRENT_DATE THEN 1 ELSE 0 END), 0)::int AS overdue,
               COALESCE(SUM(CASE WHEN p.status != 'concluido' THEN p.estimated_hours ELSE 0 END), 0)::float8 AS active_hours
        FROM users u
        LEFT JOIN projects p ON p.responsible_id = u.id
        WHERE u.sector = 'production'
        GROUP BY u.id
        ORDER BY delivered DESC, active DESC
      `);

      const stageCounts = await queryOne(`
        SELECT
          COALESCE(SUM(CASE WHEN stage = 'novo' THEN 1 ELSE 0 END), 0)::int AS novo,
          COALESCE(SUM(CASE WHEN stage = 'em_abordagem' THEN 1 ELSE 0 END), 0)::int AS em_abordagem,
          COALESCE(SUM(CASE WHEN stage = 'interessado' THEN 1 ELSE 0 END), 0)::int AS interessado,
          COALESCE(SUM(CASE WHEN stage = 'reuniao_agendada' THEN 1 ELSE 0 END), 0)::int AS reuniao_agendada,
          COALESCE(SUM(CASE WHEN stage = 'encaminhado' THEN 1 ELSE 0 END), 0)::int AS encaminhado,
          COALESCE(SUM(CASE WHEN stage = 'fechado' THEN 1 ELSE 0 END), 0)::int AS fechado
        FROM leads
      `);

      const funnel = [
        { stage: 'Novos', count: stageCounts.novo },
        { stage: 'Em abordagem', count: stageCounts.em_abordagem },
        { stage: 'Interessados', count: stageCounts.interessado },
        { stage: 'Reunião', count: stageCounts.reuniao_agendada },
        { stage: 'Encaminhados', count: stageCounts.encaminhado },
        { stage: 'Fechados', count: stageCounts.fechado },
      ];

      return res.json({
        scope: 'all',
        kpis,
        funnel,
        marketing_performance: marketingPerformance,
        production_performance: productionPerformance,
      });
    }

    if (req.user.sector === 'marketing') {
      const kpis = await queryOne(
        `SELECT
           COUNT(*)::int AS total_leads,
           COALESCE(SUM(CASE WHEN stage != 'novo' THEN 1 ELSE 0 END), 0)::int AS leads_approached,
           COALESCE(SUM(CASE WHEN stage IN ('interessado', 'reuniao_agendada', 'encaminhado', 'fechado') THEN 1 ELSE 0 END), 0)::int AS leads_qualified,
           COALESCE(SUM(CASE WHEN delegated_at IS NOT NULL THEN 1 ELSE 0 END), 0)::int AS clients_forwarded,
           COALESCE(SUM(CASE WHEN meeting_date IS NOT NULL AND stage != 'perdido' THEN 1 ELSE 0 END), 0)::int AS meetings_scheduled,
           COALESCE(SUM(CASE WHEN stage = 'fechado' THEN 1 ELSE 0 END), 0)::int AS contracts_closed
         FROM leads WHERE owner_id = $1`,
        [req.user.id]
      );

      const s = await queryOne(
        `SELECT
           COALESCE(SUM(CASE WHEN stage = 'novo' THEN 1 ELSE 0 END), 0)::int AS novo,
           COALESCE(SUM(CASE WHEN stage = 'em_abordagem' THEN 1 ELSE 0 END), 0)::int AS em_abordagem,
           COALESCE(SUM(CASE WHEN stage = 'interessado' THEN 1 ELSE 0 END), 0)::int AS interessado,
           COALESCE(SUM(CASE WHEN stage = 'reuniao_agendada' THEN 1 ELSE 0 END), 0)::int AS reuniao_agendada,
           COALESCE(SUM(CASE WHEN stage = 'encaminhado' THEN 1 ELSE 0 END), 0)::int AS encaminhado,
           COALESCE(SUM(CASE WHEN stage = 'fechado' THEN 1 ELSE 0 END), 0)::int AS fechado
         FROM leads WHERE owner_id = $1`,
        [req.user.id]
      );

      const funnel = [
        { stage: 'Novos', count: s.novo },
        { stage: 'Em abordagem', count: s.em_abordagem },
        { stage: 'Interessados', count: s.interessado },
        { stage: 'Reunião', count: s.reuniao_agendada },
        { stage: 'Encaminhados', count: s.encaminhado },
        { stage: 'Fechados', count: s.fechado },
      ];

      return res.json({ scope: 'own', sector: 'marketing', kpis, funnel });
    }

    const kpis = await queryOne(
      `SELECT
         COUNT(*)::int AS total_projects,
         COALESCE(SUM(CASE WHEN status IN ('fila', 'desenvolvimento', 'revisao') THEN 1 ELSE 0 END), 0)::int AS projects_in_progress,
         COALESCE(SUM(CASE WHEN status != 'concluido' AND due_date IS NOT NULL AND due_date < CURRENT_DATE THEN 1 ELSE 0 END), 0)::int AS projects_overdue,
         COALESCE(SUM(CASE WHEN status = 'concluido' THEN 1 ELSE 0 END), 0)::int AS projects_delivered,
         COALESCE(SUM(CASE WHEN status != 'concluido' THEN estimated_hours ELSE 0 END), 0)::float8 AS active_hours
       FROM projects WHERE responsible_id = $1`,
      [req.user.id]
    );

    const tasks = await queryOne(
      `SELECT
         COUNT(*)::int AS total,
         COALESCE(SUM(CASE WHEN t.is_completed = TRUE THEN 1 ELSE 0 END), 0)::int AS completed
       FROM project_tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE p.responsible_id = $1`,
      [req.user.id]
    );

    return res.json({
      scope: 'own',
      sector: 'production',
      kpis: { ...kpis, tasks_total: tasks?.total || 0, tasks_completed: tasks?.completed || 0 },
    });
  })
);

export default router;
