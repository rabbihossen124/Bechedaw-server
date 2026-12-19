import { Router } from 'express';
import { requireRole, verifyAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as sellerAppController from './sellerApplication.controller.js';
import {
  reviewSellerApplicationSchema,
  submitSellerApplicationSchema,
  updateSellerStatusSchema,
} from './sellerApplication.validation.js';

const router = Router();

router.post(
  '/',
  verifyAuth,
  validateRequest(submitSellerApplicationSchema),
  sellerAppController.submitApplication,
);
router.get('/me', verifyAuth, sellerAppController.getMyApplication);
router.get('/', verifyAuth, requireRole('admin'), sellerAppController.getAllApplications);
router.patch(
  '/:id/review',
  verifyAuth,
  requireRole('admin'),
  validateRequest(reviewSellerApplicationSchema),
  sellerAppController.reviewApplication,
);

export const sellerApplicationRoutes = router;

const sellerRouter = Router();

sellerRouter.get('/', verifyAuth, requireRole('admin'), sellerAppController.getAllSellers);
sellerRouter.get('/:id', verifyAuth, requireRole('admin'), sellerAppController.getSellerDetails);
sellerRouter.patch(
  '/:id/status',
  verifyAuth,
  requireRole('admin'),
  validateRequest(updateSellerStatusSchema),
  sellerAppController.updateSellerStatus,
);

export const sellerRoutes = sellerRouter;
