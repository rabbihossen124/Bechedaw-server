import { Request, Response } from 'express';
import { SellerStatus } from '../../types/index.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import * as sellerAppService from './sellerApplication.service.js';

export const submitApplication = asyncHandler(async (req: Request, res: Response) => {
  const data = await sellerAppService.submitSellerApplication(
    req.user!.id,
    req.user!.role,
    req.body,
  );
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Seller application submitted for admin review',
    data,
  });
});

export const getMyApplication = asyncHandler(async (req: Request, res: Response) => {
  const data = await sellerAppService.getMySellerApplication(req.user!.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller application status retrieved successfully',
    data,
  });
});

export const getAllApplications = asyncHandler(async (req: Request, res: Response) => {
  const statusParam = req.query.status ? String(req.query.status) : undefined;
  const result = await sellerAppService.getAllSellerApplications({
    status: statusParam as SellerStatus | undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller applications retrieved successfully',
    meta: result.meta,
    data: result.applications,
  });
});

export const reviewApplication = asyncHandler(async (req: Request, res: Response) => {
  const data = await sellerAppService.reviewSellerApplication(
    String(req.params.id),
    req.user!.id,
    req.body,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `Seller application ${req.body.status}`,
    data,
  });
});
