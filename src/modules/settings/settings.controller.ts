import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import * as settingsService from './settings.service.js';

export const getSiteSettings = asyncHandler(async (_req: Request, res: Response) => {
  const data = await settingsService.getSiteSettings();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Site settings retrieved successfully',
    data,
  });
});

export const updateSiteSettings = asyncHandler(async (req: Request, res: Response) => {
  const data = await settingsService.updateSiteSettings(req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Banner & site settings updated successfully',
    data,
  });
});
