import { Request, Response } from 'express';
import { UserRole } from '../../types/index.js';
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

export const getAllUsers = asyncHandler(async (req: Request, res: Response) => {
  const roleParam = req.query.role ? String(req.query.role) : undefined;
  const result = await userService.getAllUsers({
    search: req.query.search ? String(req.query.search) : undefined,
    role: roleParam as UserRole | undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Users retrieved successfully',
    meta: result.meta,
    data: result.users,
  });
});

export const getUserDetails = asyncHandler(async (req: Request, res: Response) => {
  const data = await userService.getUserDetailsById(String(req.params.id));
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User details retrieved successfully',
    data,
  });
});

export const toggleBanUser = asyncHandler(async (req: Request, res: Response) => {
  const data = await userService.setUserBanStatus(
    String(req.params.id),
    req.user!.id,
    Boolean(req.body.isBanned),
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: data.isBanned ? 'User has been banned' : 'User has been unbanned',
    data,
  });
});

export const promoteToSeller = asyncHandler(async (req: Request, res: Response) => {
  const data = await userService.promoteUserToSeller(String(req.params.id));
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User promoted to approved seller',
    data,
  });
});
