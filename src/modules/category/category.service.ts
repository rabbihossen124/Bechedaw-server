import { collections, getDb } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { toObjectId } from '../user/user.service.js';
import {
  ICategoryDocument,
  ICreateCategoryPayload,
  IUpdateCategoryPayload,
} from './category.interface.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getActiveCategories() {
  const db = getDb();
  return db
    .collection<ICategoryDocument>(collections.categories)
    .find({ isActive: true })
    .sort({ name: 1 })
    .toArray();
}

export async function getAllCategoriesForAdmin() {
  const db = getDb();
  return db
    .collection<ICategoryDocument>(collections.categories)
    .aggregate([
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: collections.listings,
          let: { catObjId: '$_id', catStrId: { $toString: '$_id' } },
          pipeline: [
            {
              $match: {
                $expr: {
                  $or: [
                    { $eq: ['$categoryId', '$$catObjId'] },
                    { $eq: ['$categoryId', '$$catStrId'] },
                  ],
                },
              },
            },
            { $count: 'count' },
          ],
          as: 'listingStats',
        },
      },
      {
        $addFields: {
          listingCount: {
            $ifNull: [{ $arrayElemAt: ['$listingStats.count', 0] }, 0],
          },
        },
      },
      { $project: { listingStats: 0 } },
    ])
    .toArray();
}

export async function getCategoryById(id: string) {
  const db = getDb();
  const category = await db
    .collection<ICategoryDocument>(collections.categories)
    .findOne({ _id: toObjectId(id, 'category ID') });

  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  return category;
}

export async function createCategory(payload: ICreateCategoryPayload) {
  const db = getDb();
  const col = db.collection<ICategoryDocument>(collections.categories);

  const duplicate = await col.findOne({
    name: { $regex: `^${escapeRegex(payload.name)}$`, $options: 'i' },
  });

  if (duplicate) {
    throw new ApiError(409, 'Category with this name already exists');
  }

  const now = new Date();
  const newCategory: Omit<ICategoryDocument, '_id'> = {
    name: payload.name,
    description: payload.description || '',
    image: payload.image || '',
    isActive: payload.isActive ?? true,
    createdAt: now,
    updatedAt: now,
  };

  const result = await col.insertOne(newCategory as ICategoryDocument);
  return {
    _id: result.insertedId,
    ...newCategory,
  };
}

export async function updateCategory(id: string, payload: IUpdateCategoryPayload) {
  const db = getDb();
  const objectId = toObjectId(id, 'category ID');
  const col = db.collection<ICategoryDocument>(collections.categories);

  const existing = await col.findOne({ _id: objectId });
  if (!existing) {
    throw new ApiError(404, 'Category not found');
  }

  if (payload.name !== undefined) {
    const duplicate = await col.findOne({
      _id: { $ne: objectId },
      name: { $regex: `^${escapeRegex(payload.name)}$`, $options: 'i' },
    });
    if (duplicate) {
      throw new ApiError(409, 'Another category with this name already exists');
    }
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (payload.name !== undefined) updates.name = payload.name;
  if (payload.description !== undefined) updates.description = payload.description;
  if (payload.image !== undefined) updates.image = payload.image;
  if (payload.isActive !== undefined) updates.isActive = payload.isActive;

  const updated = await col.findOneAndUpdate(
    { _id: objectId },
    { $set: updates },
    { returnDocument: 'after' },
  );

  return updated;
}

export async function deleteCategory(id: string) {
  const db = getDb();
  const objectId = toObjectId(id, 'category ID');
  const col = db.collection<ICategoryDocument>(collections.categories);

  const existing = await col.findOne({ _id: objectId });
  if (!existing) {
    throw new ApiError(404, 'Category not found');
  }

  const attachedListingsCount = await db.collection(collections.listings).countDocuments({
    $or: [{ categoryId: objectId }, { categoryId: id }],
  });

  if (attachedListingsCount > 0) {
    throw new ApiError(
      409,
      'Cannot delete category while listings are attached to it',
    );
  }

  await col.deleteOne({ _id: objectId });
  return existing;
}
