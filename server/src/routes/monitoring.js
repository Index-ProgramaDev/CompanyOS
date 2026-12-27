import express from 'express';
import { query, queryAll, queryOne } from '../db.js';
import { requireAuth, requireAdmin, asyncHandler } from '../auth.js';

const router = express.Router();

router.use(requireAuth);

router.post(
  '/heartbeat',
  asyncHandler(async (req, res) => {
    const { active = true, elapsed_seconds = 30 } = req.body || {};
    const delta = Math.max(1, Math.min(120, Math.round(Number(elapsed_seconds) || 30)));
    const isActive = Boolean(active);

    if (req.tokenId) {
      const nextStatus = isActive ? 'online' : 'idle';
      await query(
        `UPDATE sessions
         SET active_seconds = active_seconds + $1,
             idle_seconds = idle_seconds + $2,
             total_seconds = total_seconds + $3,
             status = $4,
             last_heartbeat_at = NOW(),
             last_activity_at = CASE WHEN $5::boolean THEN NOW() ELSE last_activity_at END
         WHERE token_id = $6 AND user_id = $7 AND logout_at IS NULL`,
        [isActive ? delta : 0, isActive ? 0 : delta, delta, nextStatus, isActive, req.tokenId, req.user.id]
      );
    }

    res.json({ ok: true, status: isActive ? 'online' : 'idle' });
  })
);

router.get(
  '/team',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const users = await queryAll(
      `SELECT id, name, email, sector, role_title, status AS account_status, avatar_color, weekly_capacity_hours
       FROM users
       WHERE sector != 'admin'
       ORDER BY sector ASC, name ASC`
    );

    const team = [];
    for (const u of users) {
      const todaySessions = await queryAll(
        `SELECT * FROM sessions WHERE user_id = $1 AND work_date = CURRENT_DATE ORDER BY login_at ASC`,
        [u.id]
      );

      const activeSeconds = todaySessions.reduce((s, x) => s + Number(x.active_seconds || 0), 0);
      const idleSeconds = todaySessions.reduce((s, x) => s + Number(x.idle_seconds || 0), 0);
      const totalSeconds = todaySessions.reduce((s, x) => s + Number(x.total_seconds || 0), 0);
      const firstLogin = todaySessions.length ? todaySessions[0].login_at : null;
      const latestSession = todaySessions.length ? todaySessions[todaySessions.length - 1] : null;
      const lastLogout = latestSession?.logout_at || null;
      const lastActivity = latestSession?.last_activity_at || null;
      const liveStatus = latestSession && !latestSession.logout_at ? latestSession.status : 'offline';

      let completedTasks = 0;
      let pendingTasks = 0;
      let overdueTasks = 0;

      if (u.sector === 'production') {
        const taskStats = await queryOne(
          `SELECT
             COALESCE(SUM(CASE WHEN t.is_completed = TRUE THEN 1 ELSE 0 END), 0)::int AS completed,
             COALESCE(SUM(CASE WHEN t.is_completed = FALSE THEN 1 ELSE 0 END), 0)::int AS pending,
             COALESCE(SUM(CASE WHEN t.is_completed = FALSE AND t.due_date IS NOT NULL AND t.due_date < CURRENT_DATE THEN 1 ELSE 0 END), 0)::int AS overdue
           FROM project_tasks t
           JOIN projects p ON p.id = t.project_id
           WHERE p.responsible_id = $1`,
          [u.id]
        );
        completedTasks = taskStats?.completed || 0;
        pendingTasks = taskStats?.pending || 0;
        overdueTasks = taskStats?.overdue || 0;
      } else if (u.sector === 'marketing') {
        const leadStats = await queryOne(
          `SELECT
             COALESCE(SUM(CASE WHEN stage IN ('encaminhado', 'fechado') THEN 1 ELSE 0 END), 0)::int AS completed,
             COALESCE(SUM(CASE WHEN stage IN ('novo', 'em_abordagem', 'interessado', 'reuniao_agendada') THEN 1 ELSE 0 END), 0)::int AS pending,
             COALESCE(SUM(CASE WHEN stage IN ('novo', 'em_abordagem') AND meeting_date IS NULL AND updated_at::date < CURRENT_DATE - INTERVAL '3 days' THEN 1 ELSE 0 END), 0)::int AS overdue
           FROM leads
           WHERE owner_id = $1`,
          [u.id]
        );
        completedTasks = leadStats?.completed || 0;
        pendingTasks = leadStats?.pending || 0;
        overdueTasks = leadStats?.overdue || 0;
      }

      const weeklyRows = await queryAll(
        `SELECT work_date::text AS work_date,
                COALESCE(SUM(active_seconds), 0)::int AS active_seconds,
                COALESCE(SUM(idle_seconds), 0)::int AS idle_seconds,
                COALESCE(SUM(total_seconds), 0)::int AS total_seconds
         FROM sessions
         WHERE user_id = $1 AND work_date >= CURRENT_DATE - INTERVAL '6 days'
         GROUP BY work_date
         ORDER BY work_date ASC`,
        [u.id]
      );

      team.push({
        ...u,
        live_status: u.account_status === 'inactive' ? 'offline' : liveStatus,
        active_seconds_today: activeSeconds,
        idle_seconds_today: idleSeconds,
        total_seconds_today: totalSeconds,
        first_login_today: firstLogin,
        last_logout_today: lastLogout,
        last_activity_at: lastActivity,
        tasks_completed: completedTasks,
        tasks_pending: pendingTasks,
        tasks_overdue: overdueTasks,
        weekly_history: weeklyRows,
      });
    }

    const weeklyAggregate = await queryAll(
      `SELECT work_date::text AS work_date,
              ROUND(SUM(active_seconds) / 3600.0, 1)::float8 AS active_hours,
              ROUND(SUM(idle_seconds) / 3600.0, 1)::float8 AS idle_hours,
              ROUND(SUM(total_seconds) / 3600.0, 1)::float8 AS total_hours
       FROM sessions
       WHERE work_date >= CURRENT_DATE - INTERVAL '6 days'
       GROUP BY work_date
       ORDER BY work_date ASC`
    );

    const recentLogs = await queryAll(
      `SELECT al.*, u.name AS user_name, u.sector AS user_sector, u.avatar_color AS user_color
       FROM activity_logs al
       LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.created_at DESC, al.id DESC
       LIMIT 20`
    );

    res.json({ team, weekly_aggregate: weeklyAggregate, recent_logs: recentLogs });
  })
);

export default router;
