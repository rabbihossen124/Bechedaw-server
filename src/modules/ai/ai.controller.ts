import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import * as aiService from './ai.service.js';

export const chatWithAssistant = asyncHandler(async (req: Request, res: Response) => {
  const data = await aiService.chatWithAssistant(req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Assistant response generated successfully',
    data,
  });
});
