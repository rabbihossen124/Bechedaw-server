import { Router } from 'express';
import {
  requireApprovedSeller,
  requireRole,
  verifyAuth,
} from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as listingController from './listing.controller.js';
import {
  createListingSchema,
  toggleListingFeatureSchema,
  updateListingSchema,
  updateListingStatusSchema,
} from './listing.validation.js';

const router = Router();

router.get('/', listingController.getPublicListings);
router.get('/featured', listingController.getFeaturedListings);
router.get('/my-listings', verifyAuth, requireApprovedSeller, listingController.getMyListings);
router.post(
  '/',
  verifyAuth,
  requireApprovedSeller,
  validateRequest(createListingSchema),
  listingController.createListing,
);
router.get('/admin', verifyAuth, requireRole('admin'), listingController.getAllListingsForAdmin);
router.get('/:id', listingController.getPublicListingById);

router.patch(
  '/:id/status',
  verifyAuth,
  requireRole('admin'),
  validateRequest(updateListingStatusSchema),
  listingController.updateListingStatus,
);
router.patch(
  '/:id/feature',
  verifyAuth,
  requireRole('admin'),
  validateRequest(toggleListingFeatureSchema),
  listingController.toggleListingFeatured,
);
router.patch(
  '/:id',
  verifyAuth,
  requireApprovedSeller,
  validateRequest(updateListingSchema),
  listingController.updateListing,
);
router.delete('/:id', verifyAuth, listingController.deleteListing);

export const listingRoutes = router;
