import { ObjectId, Sort } from 'mongodb';
import { collections, getDb } from '../../config/db.js';
import { UserRole } from '../../types/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { toObjectId } from '../user/user.service.js';
import {
  IAdminListingQuery,
  ICreateListingPayload,
  IListingDocument,
  IPublicListingQuery,
  ISellerListingQuery,
  IUpdateListingPayload,
  ListingStatus,
} from './listing.interface.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildFuzzyTokenPatterns(token: string): string[] {
  const clean = token.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return [];

  const patterns = new Set<string>();
  const spaced = clean.split('').map(escapeRegex).join('[\\s\\-_]*');
  patterns.add(spaced);

  if (clean.length >= 4 && clean.length <= 16) {
    // Allow 1 missing character (e.g. "ipone" -> "iphone") or 1 wrong/extra char (e.g. "laptob" -> "laptop")
    for (let i = 0; i < clean.length; i += 1) {
      const deleted = `${clean.slice(0, i)}${clean.slice(i + 1)}`;
      if (deleted.length >= 3) {
        patterns.add(deleted.split('').map(escapeRegex).join('[\\s\\-_]*'));
      }
      const wildcard = `${escapeRegex(clean.slice(0, i))}.{0,2}${escapeRegex(clean.slice(i + 1))}`;
      patterns.add(wildcard);
    }
    for (let i = 0; i < clean.length - 1; i += 1) {
      const swapped = `${clean.slice(0, i)}${clean[i + 1]}${clean[i]}${clean.slice(i + 2)}`;
      patterns.add(escapeRegex(swapped));
    }
  }

  return Array.from(patterns).slice(0, 24);
}

function buildSmartSearchFilter(rawSearch: string): Record<string, unknown> | null {
  const trimmed = rawSearch.trim();
  if (!trimmed) return null;

  const orClauses: Record<string, unknown>[] = [];
  const exactRegex = new RegExp(escapeRegex(trimmed), 'i');
  orClauses.push({ title: exactRegex }, { description: exactRegex });

  const collapsed = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (collapsed.length >= 2) {
    const flexRegex = new RegExp(collapsed.split('').map(escapeRegex).join('[\\s\\-_]*'), 'i');
    orClauses.push({ title: flexRegex }, { description: flexRegex });
  }

  const tokens = trimmed
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .slice(0, 5);

  if (tokens.length > 0) {
    const tokenAndClauses = tokens.map((token) => {
      const patterns = buildFuzzyTokenPatterns(token);
      const tokenRegex = new RegExp(patterns.join('|'), 'i');
      return { $or: [{ title: tokenRegex }, { description: tokenRegex }] };
    });
    orClauses.push(tokenAndClauses.length === 1 ? tokenAndClauses[0] : { $and: tokenAndClauses });
  }

  return { $or: orClauses };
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
    stock: typeof payload.stock === 'number' ? Math.max(1, Math.floor(payload.stock)) : 1,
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
            stock: { $ifNull: ['$stock', 1] },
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

  const isRestocking =
    existing.status === 'sold' && typeof payload.stock === 'number' && payload.stock > 0;

  if (existing.status === 'sold' && !isRestocking) {
    throw new ApiError(400, 'Sold listings can only be updated when restocking with stock > 0');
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
  if (payload.stock !== undefined) {
    updates.stock = Math.max(0, Math.floor(payload.stock));
  }
  if (payload.categoryId !== undefined) {
    updates.categoryId = await ensureActiveCategory(payload.categoryId);
  }

  if (isRestocking) {
    updates.status = 'approved';
  } else if (existing.status === 'rejected') {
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
    const selectedCategoryId = new ObjectId(query.categoryId);
    const childCategories = await db
      .collection(collections.categories)
      .find({ parentId: selectedCategoryId }, { projection: { _id: 1 } })
      .toArray();
    if (childCategories.length > 0) {
      match.categoryId = {
        $in: [selectedCategoryId, ...childCategories.map((child) => child._id)],
      };
    } else {
      match.categoryId = selectedCategoryId;
    }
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
            stock: { $ifNull: ['$stock', 1] },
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

export async function getPublicListings(query: IPublicListingQuery) {
  const db = getDb();
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(48, Math.max(1, Number(query.limit) || 12));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = {
    status: { $in: ['approved', 'active'] },
    isDeleted: { $ne: true },
  };

  if (query.categoryId && ObjectId.isValid(query.categoryId)) {
    const selectedCategoryId = new ObjectId(query.categoryId);
    const childCategories = await db
      .collection(collections.categories)
      .find({ parentId: selectedCategoryId }, { projection: { _id: 1 } })
      .toArray();
    if (childCategories.length > 0) {
      match.categoryId = {
        $in: [selectedCategoryId, ...childCategories.map((child) => child._id)],
      };
    } else {
      match.categoryId = selectedCategoryId;
    }
  }

  if (query.condition) {
    match.condition = query.condition;
  }

  if (query.location?.trim()) {
    match.location = { $regex: escapeRegex(query.location.trim()), $options: 'i' };
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceFilter: Record<string, number> = {};
    if (query.minPrice !== undefined && !Number.isNaN(query.minPrice)) {
      priceFilter.$gte = query.minPrice;
    }
    if (query.maxPrice !== undefined && !Number.isNaN(query.maxPrice)) {
      priceFilter.$lte = query.maxPrice;
    }
    if (Object.keys(priceFilter).length > 0) {
      match.price = priceFilter;
    }
  }

  if (query.search?.trim()) {
    const searchFilter = buildSmartSearchFilter(query.search);
    if (searchFilter) {
      match.$and = [...(Array.isArray(match.$and) ? match.$and : []), searchFilter];
    }
  }

  let sortStage: Sort = { createdAt: -1 };
  switch (query.sort) {
    case 'price_asc':
      sortStage = { price: 1 };
      break;
    case 'price_desc':
      sortStage = { price: -1 };
      break;
    case 'views':
    case 'popular':
      sortStage = { views: -1, createdAt: -1 };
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
            stock: { $ifNull: ['$stock', 1] },
            isFeatured: 1,
            views: 1,
            createdAt: 1,
            category: {
              _id: '$category._id',
              name: '$category.name',
            },
            seller: {
              _id: '$seller._id',
              name: '$seller.name',
              businessName: '$seller.businessName',
              profileImage: '$seller.profileImage',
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

export async function getFeaturedListings(limitParam = 8) {
  const db = getDb();
  const limit = Math.min(24, Math.max(1, Number(limitParam) || 8));

  return db
    .collection<IListingDocument>(collections.listings)
    .aggregate([
      {
        $match: {
          status: { $in: ['approved', 'active'] },
          isDeleted: { $ne: true },
        },
      },
      {
        $lookup: {
          from: collections.orders,
          let: { listingObjId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$listingId', '$$listingObjId'] },
                status: { $ne: 'cancelled' },
              },
            },
            { $count: 'count' },
          ],
          as: 'orderStats',
        },
      },
      {
        $lookup: {
          from: collections.users,
          let: { listingStrId: { $toString: '$_id' } },
          pipeline: [
            {
              $match: {
                $expr: {
                  $in: ['$$listingStrId', { $ifNull: ['$wishlist', []] }],
                },
              },
            },
            { $count: 'count' },
          ],
          as: 'wishlistStats',
        },
      },
      {
        $addFields: {
          orderCount: { $ifNull: [{ $arrayElemAt: ['$orderStats.count', 0] }, 0] },
          wishlistCount: { $ifNull: [{ $arrayElemAt: ['$wishlistStats.count', 0] }, 0] },
        },
      },
      {
        $sort: {
          orderCount: -1,
          wishlistCount: -1,
          isFeatured: -1,
          views: -1,
          createdAt: -1,
        },
      },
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
          orderCount: 1,
          wishlistCount: 1,
          createdAt: 1,
          category: {
            _id: '$category._id',
            name: '$category.name',
          },
          seller: {
            _id: '$seller._id',
            name: '$seller.name',
            businessName: '$seller.businessName',
            profileImage: '$seller.profileImage',
          },
        },
      },
    ])
    .toArray();
}

export async function getPublicListingById(listingId: string) {
  const db = getDb();
  const listingObjectId = toObjectId(listingId, 'listing ID');
  const col = db.collection<IListingDocument>(collections.listings);

  const incremented = await col.findOneAndUpdate(
    {
      _id: listingObjectId,
      status: { $in: ['approved', 'active', 'sold'] },
      isDeleted: { $ne: true },
    },
    { $inc: { views: 1 } },
    { returnDocument: 'after' },
  );

  if (!incremented) {
    throw new ApiError(404, 'Listing not found');
  }

  const [category, seller, reviews, sellerRatingAgg] = await Promise.all([
    db.collection(collections.categories).findOne(
      { _id: incremented.categoryId },
      { projection: { _id: 1, name: 1, description: 1 } },
    ),
    db.collection(collections.users).findOne(
      { _id: incremented.sellerId },
      {
        projection: {
          _id: 1,
          name: 1,
          businessName: 1,
          businessDescription: 1,
          profileImage: 1,
          address: 1,
          createdAt: 1,
        },
      },
    ),
    db
      .collection(collections.reviews)
      .aggregate([
        {
          $match: {
            $or: [{ listingId: listingObjectId }, { listingId }],
          },
        },
        { $sort: { createdAt: -1 } },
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
          },
        },
      ])
      .toArray(),
    db
      .collection(collections.reviews)
      .aggregate([
        {
          $match: {
            $or: [
              { sellerId: incremented.sellerId },
              { sellerId: incremented.sellerId.toString() },
            ],
          },
        },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
            reviewCount: { $sum: 1 },
          },
        },
      ])
      .toArray(),
  ]);

  const ratingStats = sellerRatingAgg[0] || { averageRating: 0, reviewCount: 0 };

  return {
    ...incremented,
    category,
    seller: seller
      ? {
          ...seller,
          averageRating: Number((ratingStats.averageRating || 0).toFixed(1)),
          reviewCount: ratingStats.reviewCount || 0,
        }
      : null,
    reviews,
  };
}
