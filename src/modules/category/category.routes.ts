import { Router } from 'express';
import { requireRole, verifyAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import * as categoryController from './category.controller.js';
import { createCategorySchema, updateCategorySchema } from './category.validation.js';

const router = Router();

router.get('/', categoryController.getActiveCategories);
router.get('/all', verifyAuth, requireRole('admin'), categoryController.getAllCategoriesForAdmin);
router.get('/:id', categoryController.getCategoryById);

router.post(
  '/',
  verifyAuth,
  requireRole('admin'),
  validateRequest(createCategorySchema),
  categoryController.createCategory,
);
router.patch(
  '/:id',
  verifyAuth,
  requireRole('admin'),
  validateRequest(updateCategorySchema),
  categoryController.updateCategory,
);
router.delete('/:id', verifyAuth, requireRole('admin'), categoryController.deleteCategory);

export const categoryRoutes = router;
