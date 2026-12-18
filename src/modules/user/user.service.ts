import { ObjectId } from 'mongodb';
import { collections, getDb } from '../../config/db.js';
import { UserRole } from '../../types/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { IUpdateProfilePayload, IUserDocument } from './user.interface.js';

export function toObjectId(id: string, label = 'ID'): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return new ObjectId(id);
}

export function sanitizeUser(doc: IUserDocument) {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    profileImage: doc.profileImage || doc.image || '',
    phone: doc.phone || '',
    address: doc.address || '',
    role: doc.role || 'user',
    sellerStatus: doc.sellerStatus,
    businessName: doc.businessName || '',
    businessDescription: doc.businessDescription || '',
    isBanned: Boolean(doc.isBanned),
    wishlist: Array.isArray(doc.wishlist) ? doc.wishlist : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getMyProfile(userId: string) {
  const db = getDb();
  const doc = await db
    .collection<IUserDocument>(collections.users)
    .findOne({ _id: toObjectId(userId, 'user ID') });

  if (!doc) {
    throw new ApiError(404, 'User not found');
  }

  return sanitizeUser(doc);
}

export async function updateMyProfile(
  userId: string,
  role: UserRole,
  payload: IUpdateProfilePayload,
) {
  const db = getDb();
  const objectId = toObjectId(userId, 'user ID');

  const updateFields: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  if (payload.name !== undefined) updateFields.name = payload.name;
  if (payload.profileImage !== undefined) updateFields.profileImage = payload.profileImage;
  if (payload.phone !== undefined) updateFields.phone = payload.phone;
  if (payload.address !== undefined) updateFields.address = payload.address;

  if (role === 'seller') {
    if (payload.businessName !== undefined) updateFields.businessName = payload.businessName;
    if (payload.businessDescription !== undefined) {
      updateFields.businessDescription = payload.businessDescription;
    }
  }

  const updated = await db
    .collection<IUserDocument>(collections.users)
    .findOneAndUpdate({ _id: objectId }, { $set: updateFields }, { returnDocument: 'after' });

  if (!updated) {
    throw new ApiError(404, 'User not found');
  }

  return sanitizeUser(updated);
}

export async function getMyWishlist(userId: string) {
  const db = getDb();
  const userDoc = await db
    .collection<IUserDocument>(collections.users)
    .findOne({ _id: toObjectId(userId, 'user ID') });

  if (!userDoc) {
    throw new ApiError(404, 'User not found');
  }

  const wishlistIds = (userDoc.wishlist || []).filter((id) => ObjectId.isValid(id));
  if (wishlistIds.length === 0) {
    return [];
  }

  const listingObjectIds = wishlistIds.map((id) => new ObjectId(id));
  return db
    .collection(collections.listings)
    .find({
      _id: { $in: listingObjectIds },
      status: { $in: ['approved', 'active'] },
    })
    .toArray();
}

export async function toggleWishlistItem(userId: string, listingId: string) {
  const db = getDb();
  const userObjectId = toObjectId(userId, 'user ID');
  const listingObjectId = toObjectId(listingId, 'listing ID');

  const userDoc = await db
    .collection<IUserDocument>(collections.users)
    .findOne({ _id: userObjectId });

  if (!userDoc) {
    throw new ApiError(404, 'User not found');
  }

  const currentWishlist = Array.isArray(userDoc.wishlist) ? userDoc.wishlist : [];
  const exists = currentWishlist.includes(listingId);

  if (!exists) {
    const listing = await db.collection(collections.listings).findOne({
      _id: listingObjectId,
      status: { $in: ['approved', 'active'] },
    });
    if (!listing) {
      throw new ApiError(404, 'Listing not found or unavailable');
    }
  }

  const updateOp = exists
    ? { $pull: { wishlist: listingId }, $set: { updatedAt: new Date() } }
    : { $addToSet: { wishlist: listingId }, $set: { updatedAt: new Date() } };

  const updated = await db
    .collection<IUserDocument>(collections.users)
    .findOneAndUpdate({ _id: userObjectId }, updateOp, { returnDocument: 'after' });

  return {
    added: !exists,
    wishlist: updated?.wishlist || [],
  };
}
