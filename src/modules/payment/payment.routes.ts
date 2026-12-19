import { Router } from 'express';
import {
  requireApprovedSeller,
  requireRole,
  verifyAuth,
} from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as paymentController from './payment.controller.js';
import {
  createCheckoutSessionSchema,
  verifyPaymentSessionSchema,
} from './payment.validation.js';

const router = Router();

router.post(
  '/create-checkout-session',
  verifyAuth,
  validateRequest(createCheckoutSessionSchema),
  paymentController.createCheckoutSession,
);
router.post(
  '/verify-session',
  verifyAuth,
  validateRequest(verifyPaymentSessionSchema),
  paymentController.verifySession,
);
router.get('/my-payments', verifyAuth, paymentController.getMyPayments);
router.get('/my-sales', verifyAuth, requireApprovedSeller, paymentController.getMySalesPayments);
router.get('/admin', verifyAuth, requireRole('admin'), paymentController.getAllPaymentsForAdmin);
router.patch('/:id/refund', verifyAuth, requireRole('admin'), paymentController.refundPayment);

export const paymentRoutes = router;
