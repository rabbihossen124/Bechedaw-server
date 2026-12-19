import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import * as reviewService from './review.service.js';

export const createReview = asyncHandler(async (req: Request, res: Response) => {
  const data = await reviewService.createReview(req.user!.id, req.body);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Review submitted successfully',
    data,
  });
});

export const getMyReviews = asyncHandler(async (req: Request, res: Response) => {
  const result = await reviewService.getMyReviews(
    req.user!.id,
    req.query.page ? Number(req.query.page) : 1,
    req.query.limit ? Number(req.query.limit) : 10,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'My reviews retrieved successfully',
    meta: result.meta,
    data: result.reviews,
  });
});

export const getSellerReviews = asyncHandler(async (req: Request, res: Response) => {
  const result = await reviewService.getReviewsByTarget(
    'sellerId',
    String(req.params.sellerId),
    req.query.page ? Number(req.query.page) : 1,
    req.query.limit ? Number(req.query.limit) : 10,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller reviews retrieved successfully',
    meta: result.meta,
    data: {
      summary: result.summary,
      reviews: result.reviews,
    },
  });
});

export const getListingReviews = asyncHandler(async (req: Request, res: Response) => {
  const result = await reviewService.getReviewsByTarget(
    'listingId',
    String(req.params.listingId),
    req.query.page ? Number(req.query.page) : 1,
    req.query.limit ? Number(req.query.limit) : 10,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Listing reviews retrieved successfully',
    meta: result.meta,
    data: {
      summary: result.summary,
      reviews: result.reviews,
    },
  });
});

export const getTestimonials = asyncHandler(async (req: Request, res: Response) => {
  const data = await reviewService.getTestimonials(
    req.query.limit ? Number(req.query.limit) : 6,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Testimonials retrieved successfully',
    data,
  });
});

export const getAllReviewsForAdmin = asyncHandler(async (req: Request, res: Response) => {
  const result = await reviewService.getAllReviewsForAdmin({
    rating: req.query.rating !== undefined && req.query.rating !== ''
      ? Number(req.query.rating)
      : undefined,
    search: req.query.search ? String(req.query.search) : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'All reviews retrieved successfully',
    meta: result.meta,
    data: result.reviews,
  });
});

export const deleteReview = asyncHandler(async (req: Request, res: Response) => {
  const data = await reviewService.deleteReview(String(req.params.id));
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Review removed successfully',
    data,
  });
});
