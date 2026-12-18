import { Router } from 'express';
import { verifyAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as userController from './user.controller.js';
import { updateProfileSchema } from './user.validation.js';

const router = Router();

router.get('/me', verifyAuth, userController.getMyProfile);
router.patch('/me', verifyAuth, validateRequest(updateProfileSchema), userController.updateMyProfile);
router.get('/me/wishlist', verifyAuth, userController.getMyWishlist);
router.post('/me/wishlist/:listingId', verifyAuth, userController.toggleWishlist);

export const userRoutes = router;
