import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import * as userService from './user.service.js';

export const getMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const data = await userService.getMyProfile(req.user!.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Profile retrieved successfully',
    data,
  });
});

export const updateMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const data = await userService.updateMyProfile(req.user!.id, req.user!.role, req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Profile updated successfully',
    data,
  });
});

export const getMyWishlist = asyncHandler(async (req: Request, res: Response) => {
  const data = await userService.getMyWishlist(req.user!.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Wishlist retrieved successfully',
    data,
  });
});

export const toggleWishlist = asyncHandler(async (req: Request, res: Response) => {
  const data = await userService.toggleWishlistItem(req.user!.id, String(req.params.listingId));
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: data.added ? 'Listing added to wishlist' : 'Listing removed from wishlist',
    data,
  });
});
