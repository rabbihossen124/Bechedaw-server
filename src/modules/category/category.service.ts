import { ObjectId } from 'mongodb';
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

function normalizeParentId(raw?: string | null): ObjectId | null {
  if (!raw || !raw.trim()) return null;
  return toObjectId(raw.trim(), 'parent category ID');
}

export async function getActiveCategories() {
  const db = getDb();
  return db
    .collection<ICategoryDocument>(collections.categories)
    .aggregate([
      { $match: { isActive: true } },
      { $sort: { name: 1 } },
      {
        $lookup: {
          from: collections.categories,
          localField: 'parentId',
          foreignField: '_id',
          as: 'parentDoc',
        },
      },
      {
        $addFields: {
          parentId: { $ifNull: ['$parentId', null] },
          parentName: {
            $ifNull: [{ $arrayElemAt: ['$parentDoc.name', 0] }, null],
          },
        },
      },
      { $project: { parentDoc: 0 } },
    ])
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
          from: collections.categories,
          localField: 'parentId',
          foreignField: '_id',
          as: 'parentDoc',
        },
      },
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
          parentId: { $ifNull: ['$parentId', null] },
          parentName: {
            $ifNull: [{ $arrayElemAt: ['$parentDoc.name', 0] }, null],
          },
          listingCount: {
            $ifNull: [{ $arrayElemAt: ['$listingStats.count', 0] }, 0],
          },
        },
      },
      { $project: { listingStats: 0, parentDoc: 0 } },
    ])
    .toArray();
}

export async function getCategoryById(id: string) {
  const db = getDb();
  const objectId = toObjectId(id, 'category ID');
  const [category] = await db
    .collection<ICategoryDocument>(collections.categories)
    .aggregate([
      { $match: { _id: objectId } },
      {
        $lookup: {
          from: collections.categories,
          localField: 'parentId',
          foreignField: '_id',
          as: 'parentDoc',
        },
      },
      {
        $addFields: {
          parentId: { $ifNull: ['$parentId', null] },
          parentName: {
            $ifNull: [{ $arrayElemAt: ['$parentDoc.name', 0] }, null],
          },
        },
      },
      { $project: { parentDoc: 0 } },
    ])
    .toArray();

  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  return category;
}

export async function createCategory(payload: ICreateCategoryPayload) {
  const db = getDb();
  const col = db.collection<ICategoryDocument>(collections.categories);

  const parentId = normalizeParentId(payload.parentId);
  if (parentId) {
    const parentExists = await col.findOne({ _id: parentId });
    if (!parentExists) {
      throw new ApiError(404, 'Parent category not found');
    }
    if (parentExists.parentId) {
      throw new ApiError(400, 'Please select a main category as the parent');
    }
  }

  const duplicate = await col.findOne({
    name: { $regex: `^${escapeRegex(payload.name)}$`, $options: 'i' },
    parentId: parentId ?? null,
  });

  if (duplicate) {
    throw new ApiError(409, 'Category with this name already exists here');
  }

  const now = new Date();
  const newCategory: Omit<ICategoryDocument, '_id'> = {
    name: payload.name,
    description: payload.description || '',
    image: payload.image || '',
    parentId,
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

  const nextParentId =
    payload.parentId !== undefined ? normalizeParentId(payload.parentId) : existing.parentId ?? null;

  if (nextParentId) {
    if (nextParentId.equals(objectId)) {
      throw new ApiError(400, 'A category cannot be its own parent');
    }
    const parentDoc = await col.findOne({ _id: nextParentId });
    if (!parentDoc) {
      throw new ApiError(404, 'Parent category not found');
    }
    if (parentDoc.parentId) {
      throw new ApiError(400, 'Please select a main category as the parent');
    }
    const hasChildren = await col.countDocuments({ parentId: objectId });
    if (hasChildren > 0) {
      throw new ApiError(
        400,
        'Cannot turn a category with subcategories into a subcategory',
      );
    }
  }

  const nextName = payload.name !== undefined ? payload.name : existing.name;
  if (payload.name !== undefined || payload.parentId !== undefined) {
    const duplicate = await col.findOne({
      _id: { $ne: objectId },
      name: { $regex: `^${escapeRegex(nextName)}$`, $options: 'i' },
      parentId: nextParentId,
    });
    if (duplicate) {
      throw new ApiError(409, 'Another category with this name already exists here');
    }
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (payload.name !== undefined) updates.name = payload.name;
  if (payload.description !== undefined) updates.description = payload.description;
  if (payload.image !== undefined) updates.image = payload.image;
  if (payload.parentId !== undefined) updates.parentId = nextParentId;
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

  const childCount = await col.countDocuments({ parentId: objectId });
  if (childCount > 0) {
    throw new ApiError(
      409,
      'Cannot delete category while subcategories are attached to it',
    );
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
