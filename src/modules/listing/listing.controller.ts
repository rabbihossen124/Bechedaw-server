import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import { ListingCondition, ListingStatus } from './listing.interface.js';
import * as listingService from './listing.service.js';

export const createListing = asyncHandler(async (req: Request, res: Response) => {
  const data = await listingService.createListing(req.user!.id, req.body);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Listing created and submitted for admin approval',
    data,
  });
});

export const getMyListings = asyncHandler(async (req: Request, res: Response) => {
  const statusParam = req.query.status ? String(req.query.status) : undefined;
  const result = await listingService.getSellerListings(req.user!.id, {
    status: statusParam as ListingStatus | undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller listings retrieved successfully',
    meta: result.meta,
    data: result.listings,
  });
});

export const updateListing = asyncHandler(async (req: Request, res: Response) => {
  const data = await listingService.updateSellerListing(
    String(req.params.id),
    req.user!.id,
    req.body,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Listing updated successfully',
    data,
  });
});

export const deleteListing = asyncHandler(async (req: Request, res: Response) => {
  const data = await listingService.deleteListing(
    String(req.params.id),
    req.user!.id,
    req.user!.role,
    req.user!.sellerStatus,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: data.softDeleted
      ? 'Listing archived to preserve order history'
      : 'Listing deleted successfully',
    data: data.listing,
  });
});

export const getAllListingsForAdmin = asyncHandler(async (req: Request, res: Response) => {
  const isFeaturedParam = req.query.isFeatured;
  const result = await listingService.getAllListingsForAdmin({
    search: req.query.search ? String(req.query.search) : undefined,
    status: req.query.status ? (String(req.query.status) as ListingStatus) : undefined,
    categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
    condition: req.query.condition ? (String(req.query.condition) as ListingCondition) : undefined,
    isFeatured:
      isFeaturedParam === 'true' ? true : isFeaturedParam === 'false' ? false : undefined,
    sort: req.query.sort
      ? (String(req.query.sort) as 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'views')
      : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Listings retrieved successfully',
    meta: result.meta,
    data: result.listings,
  });
});

export const updateListingStatus = asyncHandler(async (req: Request, res: Response) => {
  const data = await listingService.updateListingStatus(
    String(req.params.id),
    req.body.status,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `Listing status updated to ${req.body.status}`,
    data,
  });
});

export const toggleListingFeatured = asyncHandler(async (req: Request, res: Response) => {
  const data = await listingService.toggleListingFeatured(
    String(req.params.id),
    Boolean(req.body.isFeatured),
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: req.body.isFeatured ? 'Listing marked as featured' : 'Listing removed from featured',
    data,
  });
});

export const getPublicListings = asyncHandler(async (req: Request, res: Response) => {
  const minPriceRaw = req.query.minPrice;
  const maxPriceRaw = req.query.maxPrice;
  const categoryParam = req.query.categoryId || req.query.category;

  const result = await listingService.getPublicListings({
    search: req.query.search ? String(req.query.search) : undefined,
    categoryId: categoryParam ? String(categoryParam) : undefined,
    minPrice: minPriceRaw !== undefined && minPriceRaw !== '' ? Number(minPriceRaw) : undefined,
    maxPrice: maxPriceRaw !== undefined && maxPriceRaw !== '' ? Number(maxPriceRaw) : undefined,
    condition: req.query.condition ? (String(req.query.condition) as ListingCondition) : undefined,
    location: req.query.location ? String(req.query.location) : undefined,
    sort: req.query.sort
      ? (String(req.query.sort) as 'newest' | 'price_asc' | 'price_desc' | 'views' | 'popular')
      : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 12,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Listings retrieved successfully',
    meta: result.meta,
    data: result.listings,
  });
});

export const getFeaturedListings = asyncHandler(async (req: Request, res: Response) => {
  const data = await listingService.getFeaturedListings(
    req.query.limit ? Number(req.query.limit) : 8,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Featured listings retrieved successfully',
    data,
  });
});

export const getPublicListingById = asyncHandler(async (req: Request, res: Response) => {
  const data = await listingService.getPublicListingById(String(req.params.id));
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Listing details retrieved successfully',
    data,
  });
});
