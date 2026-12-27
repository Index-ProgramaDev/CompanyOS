import express from 'express';
import { query, getSettingsMap, logActivity } from '../db.js';
import { requireAuth, requireAdmin, asyncHandler } from '../auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireAdmin);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ settings: await getSettingsMap() });
  })
);

router.put(
  '/',
  asyncHandler(async (req, res) => {
    const allowed = [
      'company_name',
      'company_subtitle',
      'idle_timeout_minutes',
      'default_weekly_capacity_hours',
      'transparent_monitoring_notice',
    ];

    for (const key of allowed) {
      if (req.body && req.body[key] !== undefined) {
        await query(
          `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [key, String(req.body[key]).trim()]
        );
      }
    }

    await logActivity(req.user.id, 'settings_updated', 'Atualizou as configurações gerais da plataforma.', 'settings', null);
    res.json({ settings: await getSettingsMap() });
  })
);

export default router;
