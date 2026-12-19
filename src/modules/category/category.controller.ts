import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import * as categoryService from './category.service.js';

export const getActiveCategories = asyncHandler(async (_req: Request, res: Response) => {
  const data = await categoryService.getActiveCategories();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Categories retrieved successfully',
    data,
  });
});

export const getAllCategoriesForAdmin = asyncHandler(async (_req: Request, res: Response) => {
  const data = await categoryService.getAllCategoriesForAdmin();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'All categories retrieved successfully',
    data,
  });
});

export const getCategoryById = asyncHandler(async (req: Request, res: Response) => {
  const data = await categoryService.getCategoryById(String(req.params.id));
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Category retrieved successfully',
    data,
  });
});

export const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const data = await categoryService.createCategory(req.body);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Category created successfully',
    data,
  });
});

export const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const data = await categoryService.updateCategory(String(req.params.id), req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Category updated successfully',
    data,
  });
});

export const deleteCategory = asyncHandler(async (req: Request, res: Response) => {
  const data = await categoryService.deleteCategory(String(req.params.id));
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Category deleted successfully',
    data,
  });
});
