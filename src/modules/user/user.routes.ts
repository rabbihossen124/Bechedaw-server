import { Router } from 'express';
import { requireRole, verifyAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as userController from './user.controller.js';
import { toggleBanSchema, updateProfileSchema } from './user.validation.js';

const router = Router();

router.get('/me', verifyAuth, userController.getMyProfile);
router.patch('/me', verifyAuth, validateRequest(updateProfileSchema), userController.updateMyProfile);
router.get('/me/wishlist', verifyAuth, userController.getMyWishlist);
router.post('/me/wishlist/:listingId', verifyAuth, userController.toggleWishlist);

router.get('/', verifyAuth, requireRole('admin'), userController.getAllUsers);
router.get('/:id', verifyAuth, requireRole('admin'), userController.getUserDetails);
router.patch(
  '/:id/ban',
  verifyAuth,
  requireRole('admin'),
  validateRequest(toggleBanSchema),
  userController.toggleBanUser,
);
router.patch('/:id/promote', verifyAuth, requireRole('admin'), userController.promoteToSeller);

export const userRoutes = router;
