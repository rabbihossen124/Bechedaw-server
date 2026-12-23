import { Router } from 'express';
import { requireRole, verifyAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as settingsController from './settings.controller.js';
import { updateSiteSettingsSchema } from './settings.validation.js';

const router = Router();

router.get('/', settingsController.getSiteSettings);
router.patch(
  '/',
  verifyAuth,
  requireRole('admin'),
  validateRequest(updateSiteSettingsSchema),
  settingsController.updateSiteSettings,
);

export const settingsRoutes = router;
