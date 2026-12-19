import { collections, getDb } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { IOrderDocument } from '../order/order.interface.js';
import { toObjectId } from '../user/user.service.js';
import {
  IAdminReviewQuery,
  ICreateReviewPayload,
  IReviewDocument,
} from './review.interface.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildReviewLookupStages() {
  return [
    {
      $lookup: {
        from: collections.users,
        localField: 'reviewerId',
        foreignField: '_id',
        as: 'reviewer',
      },
    },
    { $unwind: { path: '$reviewer', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: collections.users,
        localField: 'sellerId',
        foreignField: '_id',
        as: 'seller',
      },
    },
    { $unwind: { path: '$seller', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: collections.listings,
        localField: 'listingId',
        foreignField: '_id',
        as: 'listing',
      },
    },
    { $unwind: { path: '$listing', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        orderId: 1,
        reviewerId: 1,
        sellerId: 1,
        listingId: 1,
        rating: 1,
        comment: 1,
        createdAt: 1,
        reviewer: {
          _id: '$reviewer._id',
          name: '$reviewer.name',
          email: '$reviewer.email',
          profileImage: '$reviewer.profileImage',
        },
        seller: {
          _id: '$seller._id',
          name: '$seller.name',
          businessName: '$seller.businessName',
          profileImage: '$seller.profileImage',
        },
        listing: {
          _id: '$listing._id',
          title: '$listing.title',
          images: '$listing.images',
        },
      },
    },
  ];
}

export async function createReview(reviewerId: string, payload: ICreateReviewPayload) {
  const db = getDb();
  const orderObjectId = toObjectId(payload.orderId, 'order ID');
  const reviewerObjectId = toObjectId(reviewerId, 'reviewer ID');

  const order = await db.collection<IOrderDocument>(collections.orders).findOne({
    _id: orderObjectId,
  });

  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  if (order.buyerId.toString() !== reviewerId) {
    throw new ApiError(403, 'Only the buyer can review this order');
  }

  if (order.status !== 'delivered') {
    throw new ApiError(400, 'Reviews can only be submitted for delivered orders');
  }

  const reviewsCol = db.collection<IReviewDocument>(collections.reviews);
  const existingReview = await reviewsCol.findOne({ orderId: orderObjectId });

  if (existingReview) {
    throw new ApiError(409, 'A review has already been submitted for this order');
  }

  const newReview: Omit<IReviewDocument, '_id'> = {
    orderId: orderObjectId,
    reviewerId: reviewerObjectId,
    sellerId: order.sellerId,
    listingId: order.listingId,
    rating: payload.rating,
    comment: payload.comment,
    createdAt: new Date(),
  };

  const result = await reviewsCol.insertOne(newReview as IReviewDocument);

  return {
    _id: result.insertedId,
    ...newReview,
  };
}

export async function getMyReviews(reviewerId: string, pageParam = 1, limitParam = 10) {
  const db = getDb();
  const reviewerObjectId = toObjectId(reviewerId, 'reviewer ID');
  const page = Math.max(1, Number(pageParam) || 1);
  const limit = Math.min(50, Math.max(1, Number(limitParam) || 10));
  const skip = (page - 1) * limit;

  const col = db.collection<IReviewDocument>(collections.reviews);
  const match = { reviewerId: reviewerObjectId };

  const [reviews, total] = await Promise.all([
    col
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...buildReviewLookupStages(),
      ])
      .toArray(),
    col.countDocuments(match),
  ]);

  return {
    reviews,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getReviewsByTarget(
  field: 'sellerId' | 'listingId',
  targetId: string,
  pageParam = 1,
  limitParam = 10,
) {
  const db = getDb();
  const targetObjectId = toObjectId(targetId, field === 'sellerId' ? 'seller ID' : 'listing ID');
  const page = Math.max(1, Number(pageParam) || 1);
  const limit = Math.min(50, Math.max(1, Number(limitParam) || 10));
  const skip = (page - 1) * limit;

  const col = db.collection<IReviewDocument>(collections.reviews);
  const match = { [field]: targetObjectId };

  const [reviews, statsAgg] = await Promise.all([
    col
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...buildReviewLookupStages(),
        {
          $project: {
            'reviewer.email': 0,
          },
        },
      ])
      .toArray(),
    col
      .aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
            totalReviews: { $sum: 1 },
          },
        },
      ])
      .toArray(),
  ]);

  const stats = statsAgg[0] || { averageRating: 0, totalReviews: 0 };

  return {
    summary: {
      averageRating: Number((stats.averageRating || 0).toFixed(1)),
      totalReviews: stats.totalReviews || 0,
    },
    reviews,
    meta: {
      page,
      limit,
      total: stats.totalReviews || 0,
      totalPages: Math.ceil((stats.totalReviews || 0) / limit) || 1,
    },
  };
}

export async function getTestimonials(limitParam = 6) {
  const db = getDb();
  const limit = Math.min(12, Math.max(1, Number(limitParam) || 6));

  return db
    .collection<IReviewDocument>(collections.reviews)
    .aggregate([
      { $match: { rating: { $gte: 4 } } },
      { $sort: { rating: -1, createdAt: -1 } },
      { $limit: limit },
      ...buildReviewLookupStages(),
      {
        $project: {
          _id: 1,
          rating: 1,
          comment: 1,
          createdAt: 1,
          reviewer: {
            _id: '$reviewer._id',
            name: '$reviewer.name',
            profileImage: '$reviewer.profileImage',
          },
          listing: {
            _id: '$listing._id',
            title: '$listing.title',
          },
        },
      },
    ])
    .toArray();
}

export async function getAllReviewsForAdmin(query: IAdminReviewQuery) {
  const db = getDb();
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = {};
  if (query.rating !== undefined && !Number.isNaN(query.rating)) {
    match.rating = query.rating;
  }

  const pipeline: Record<string, unknown>[] = [
    { $match: match },
    ...buildReviewLookupStages(),
  ];

  const searchTerm = query.search?.trim();
  if (searchTerm) {
    const regex = new RegExp(escapeRegex(searchTerm), 'i');
    pipeline.push({
      $match: {
        $or: [
          { comment: regex },
          { 'reviewer.name': regex },
          { 'reviewer.email': regex },
          { 'seller.name': regex },
          { 'listing.title': regex },
        ],
      },
    });
  }

  const [facetResult] = await db
    .collection<IReviewDocument>(collections.reviews)
    .aggregate([
      ...pipeline,
      { $sort: { createdAt: -1 } },
      {
        $facet: {
          reviews: [{ $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: 'count' }],
        },
      },
    ])
    .toArray();

  const reviews = facetResult?.reviews || [];
  const total = facetResult?.totalCount?.[0]?.count || 0;

  return {
    reviews,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function deleteReview(reviewId: string) {
  const db = getDb();
  const reviewObjectId = toObjectId(reviewId, 'review ID');
  const col = db.collection<IReviewDocument>(collections.reviews);

  const deleted = await col.findOneAndDelete({ _id: reviewObjectId });
  if (!deleted) {
    throw new ApiError(404, 'Review not found');
  }

  return deleted;
}
