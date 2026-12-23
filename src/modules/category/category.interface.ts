import { ObjectId } from 'mongodb';

export interface ICategoryDocument {
  _id: ObjectId;
  name: string;
  description: string;
  image: string;
  parentId?: ObjectId | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt?: Date;
}

export interface ICreateCategoryPayload {
  name: string;
  description?: string;
  image?: string;
  parentId?: string | null;
  isActive?: boolean;
}

export interface IUpdateCategoryPayload {
  name?: string;
  description?: string;
  image?: string;
  parentId?: string | null;
  isActive?: boolean;
}
