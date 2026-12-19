import { Router } from 'express';
import {
  requireApprovedSeller,
  requireRole,
  verifyAuth,
} from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as orderController from './order.controller.js';
import { createOrderSchema, updateOrderStatusSchema } from './order.validation.js';

const router = Router();

router.post('/', verifyAuth, validateRequest(createOrderSchema), orderController.createOrder);
router.get('/my-orders', verifyAuth, orderController.getMyOrders);
router.get('/my-sales', verifyAuth, requireApprovedSeller, orderController.getMySales);
router.get('/admin', verifyAuth, requireRole('admin'), orderController.getAllOrdersForAdmin);
router.get('/:id', verifyAuth, orderController.getOrderById);
router.patch(
  '/:id/status',
  verifyAuth,
  validateRequest(updateOrderStatusSchema),
  orderController.updateOrderStatus,
);

export const orderRoutes = router;
