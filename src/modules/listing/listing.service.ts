import { ObjectId, Sort } from 'mongodb';
import { collections, getDb } from '../../config/db.js';
import { UserRole } from '../../types/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { toObjectId } from '../user/user.service.js';
import {
  IAdminListingQuery,
  ICreateListingPayload,
  IListingDocument,
  ISellerListingQuery,
  IUpdateListingPayload,
  ListingStatus,
} from './listing.interface.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function ensureActiveCategory(categoryId: string): Promise<ObjectId> {
  const db = getDb();
  const categoryObjectId = toObjectId(categoryId, 'category ID');
  const category = await db.collection(collections.categories).findOne({
    _id: categoryObjectId,
    isActive: true,
  });

  if (!category) {
    throw new ApiError(404, 'Active category not found');
  }

  return categoryObjectId;
}

export async function createListing(sellerId: string, payload: ICreateListingPayload) {
  const db = getDb();
  const categoryObjectId = await ensureActiveCategory(payload.categoryId);
  const sellerObjectId = toObjectId(sellerId, 'seller ID');

  const now = new Date();
  const newListing: Omit<IListingDocument, '_id'> = {
    title: payload.title,
    description: payload.description,
    images: payload.images,
    price: payload.price,
    categoryId: categoryObjectId,
    condition: payload.condition,
    location: payload.location,
    sellerId: sellerObjectId,
    status: 'pending',
    isFeatured: false,
    views: 0,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
  };

  const result = await db
    .collection<IListingDocument>(collections.listings)
    .insertOne(newListing as IListingDocument);

  return {
    _id: result.insertedId,
    ...newListing,
  };
}

export async function getSellerListings(sellerId: string, query: ISellerListingQuery) {
  const db = getDb();
  const sellerObjectId = toObjectId(sellerId, 'seller ID');
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = {
    $or: [{ sellerId: sellerObjectId }, { sellerId }],
    isDeleted: { $ne: true },
  };

  if (query.status) {
    match.status = query.status;
  }

  const col = db.collection<IListingDocument>(collections.listings);
  const [listings, total] = await Promise.all([
    col
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: collections.categories,
            localField: 'categoryId',
            foreignField: '_id',
            as: 'category',
          },
        },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            title: 1,
            description: 1,
            images: 1,
            price: 1,
            categoryId: 1,
            condition: 1,
            location: 1,
            sellerId: 1,
            status: 1,
            isFeatured: 1,
            views: 1,
            createdAt: 1,
            updatedAt: 1,
            category: {
              _id: '$category._id',
              name: '$category.name',
            },
          },
        },
      ])
      .toArray(),
    col.countDocuments(match),
  ]);

  return {
    listings,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function updateSellerListing(
  listingId: string,
  sellerId: string,
  payload: IUpdateListingPayload,
) {
  const db = getDb();
  const listingObjectId = toObjectId(listingId, 'listing ID');
  const col = db.collection<IListingDocument>(collections.listings);

  const existing = await col.findOne({ _id: listingObjectId, isDeleted: { $ne: true } });
  if (!existing) {
    throw new ApiError(404, 'Listing not found');
  }

  if (existing.sellerId.toString() !== sellerId) {
    throw new ApiError(403, 'You can only update your own listings');
  }

  if (existing.status === 'sold') {
    throw new ApiError(400, 'Sold listings cannot be edited');
  }

  const activeOrderCount = await db.collection(collections.orders).countDocuments({
    $or: [{ listingId: listingObjectId }, { listingId }],
    status: { $in: ['confirmed', 'shipped', 'delivered'] },
  });

  if (activeOrderCount > 0 && payload.price !== undefined && payload.price !== existing.price) {
    throw new ApiError(400, 'Cannot change price of a listing with confirmed orders');
  }

  const updates: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  if (payload.title !== undefined) updates.title = payload.title;
  if (payload.description !== undefined) updates.description = payload.description;
  if (payload.images !== undefined) updates.images = payload.images;
  if (payload.price !== undefined) updates.price = payload.price;
  if (payload.condition !== undefined) updates.condition = payload.condition;
  if (payload.location !== undefined) updates.location = payload.location;
  if (payload.categoryId !== undefined) {
    updates.categoryId = await ensureActiveCategory(payload.categoryId);
  }

  if (existing.status === 'rejected') {
    updates.status = 'pending';
  }

  const updated = await col.findOneAndUpdate(
    { _id: listingObjectId },
    { $set: updates },
    { returnDocument: 'after' },
  );

  return updated;
}

export async function deleteListing(
  listingId: string,
  requesterId: string,
  requesterRole: UserRole,
  sellerStatus?: string,
) {
  const db = getDb();
  const listingObjectId = toObjectId(listingId, 'listing ID');
  const col = db.collection<IListingDocument>(collections.listings);

  const existing = await col.findOne({ _id: listingObjectId, isDeleted: { $ne: true } });
  if (!existing) {
    throw new ApiError(404, 'Listing not found');
  }

  const isAdmin = requesterRole === 'admin';
  const isApprovedOwner =
    requesterRole === 'seller' &&
    sellerStatus === 'approved' &&
    existing.sellerId.toString() === requesterId;

  if (!isAdmin && !isApprovedOwner) {
    throw new ApiError(403, 'You do not have permission to delete this listing');
  }

  const orderCount = await db.collection(collections.orders).countDocuments({
    $or: [{ listingId: listingObjectId }, { listingId }],
  });

  if (orderCount > 0) {
    const softDeleted = await col.findOneAndUpdate(
      { _id: listingObjectId },
      {
        $set: {
          isDeleted: true,
          isFeatured: false,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
    return { softDeleted: true, listing: softDeleted };
  }

  await col.deleteOne({ _id: listingObjectId });
  return { softDeleted: false, listing: existing };
}

export async function getAllListingsForAdmin(query: IAdminListingQuery) {
  const db = getDb();
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = { isDeleted: { $ne: true } };

  if (query.status) {
    match.status = query.status;
  }
  if (query.condition) {
    match.condition = query.condition;
  }
  if (query.isFeatured !== undefined) {
    match.isFeatured = query.isFeatured;
  }
  if (query.categoryId && ObjectId.isValid(query.categoryId)) {
    match.categoryId = new ObjectId(query.categoryId);
  }
  if (query.search?.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
    match.$or = [{ title: regex }, { description: regex }, { location: regex }];
  }

  let sortStage: Sort = { createdAt: -1 };
  switch (query.sort) {
    case 'oldest':
      sortStage = { createdAt: 1 };
      break;
    case 'price_asc':
      sortStage = { price: 1 };
      break;
    case 'price_desc':
      sortStage = { price: -1 };
      break;
    case 'views':
      sortStage = { views: -1 };
      break;
    default:
      sortStage = { createdAt: -1 };
  }

  const col = db.collection<IListingDocument>(collections.listings);
  const [listings, total] = await Promise.all([
    col
      .aggregate([
        { $match: match },
        { $sort: sortStage },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: collections.categories,
            localField: 'categoryId',
            foreignField: '_id',
            as: 'category',
          },
        },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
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
          $project: {
            _id: 1,
            title: 1,
            description: 1,
            images: 1,
            price: 1,
            categoryId: 1,
            condition: 1,
            location: 1,
            sellerId: 1,
            status: 1,
            isFeatured: 1,
            views: 1,
            createdAt: 1,
            updatedAt: 1,
            category: {
              _id: '$category._id',
              name: '$category.name',
            },
            seller: {
              _id: '$seller._id',
              name: '$seller.name',
              email: '$seller.email',
              businessName: '$seller.businessName',
            },
          },
        },
      ])
      .toArray(),
    col.countDocuments(match),
  ]);

  return {
    listings,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function updateListingStatus(listingId: string, status: ListingStatus) {
  const db = getDb();
  const listingObjectId = toObjectId(listingId, 'listing ID');
  const col = db.collection<IListingDocument>(collections.listings);

  const existing = await col.findOne({ _id: listingObjectId, isDeleted: { $ne: true } });
  if (!existing) {
    throw new ApiError(404, 'Listing not found');
  }

  const updates: Record<string, unknown> = {
    status,
    updatedAt: new Date(),
  };

  if (status === 'rejected' || status === 'pending' || status === 'sold') {
    updates.isFeatured = false;
  }

  return col.findOneAndUpdate(
    { _id: listingObjectId },
    { $set: updates },
    { returnDocument: 'after' },
  );
}

export async function toggleListingFeatured(listingId: string, isFeatured: boolean) {
  const db = getDb();
  const listingObjectId = toObjectId(listingId, 'listing ID');
  const col = db.collection<IListingDocument>(collections.listings);

  const existing = await col.findOne({ _id: listingObjectId, isDeleted: { $ne: true } });
  if (!existing) {
    throw new ApiError(404, 'Listing not found');
  }

  if (isFeatured && existing.status !== 'approved' && existing.status !== 'active') {
    throw new ApiError(400, 'Only approved or active listings can be featured');
  }

  return col.findOneAndUpdate(
    { _id: listingObjectId },
    { $set: { isFeatured, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
}
