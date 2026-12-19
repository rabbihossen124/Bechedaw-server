import { Router } from 'express';
import { requireRole, verifyAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as reviewController from './review.controller.js';
import { createReviewSchema } from './review.validation.js';

const router = Router();

router.get('/testimonials', reviewController.getTestimonials);
router.get('/seller/:sellerId', reviewController.getSellerReviews);
router.get('/listing/:listingId', reviewController.getListingReviews);

router.post('/', verifyAuth, validateRequest(createReviewSchema), reviewController.createReview);
router.get('/my-reviews', verifyAuth, reviewController.getMyReviews);

router.get('/admin', verifyAuth, requireRole('admin'), reviewController.getAllReviewsForAdmin);
router.delete('/:id', verifyAuth, requireRole('admin'), reviewController.deleteReview);

export const reviewRoutes = router;
