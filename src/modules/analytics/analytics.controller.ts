import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import * as analyticsService from './analytics.service.js';

export const getUserAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const data = await analyticsService.getUserAnalytics(req.user!.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User analytics retrieved successfully',
    data,
  });
});

export const getSellerAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const data = await analyticsService.getSellerAnalytics(req.user!.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller analytics retrieved successfully',
    data,
  });
});

export const getAdminAnalytics = asyncHandler(async (_req: Request, res: Response) => {
  const data = await analyticsService.getAdminAnalytics();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Admin analytics retrieved successfully',
    data,
  });
});
