import { ObjectId } from 'mongodb';
import { SellerStatus, UserRole } from '../../types/index.js';

export interface IUserDocument {
  _id: ObjectId;
  name: string;
  email: string;
  profileImage?: string;
  image?: string;
  phone?: string;
  address?: string;
  role: UserRole;
  sellerStatus?: SellerStatus;
  businessName?: string;
  businessDescription?: string;
  isBanned?: boolean;
  wishlist?: string[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IUpdateProfilePayload {
  name?: string;
  profileImage?: string;
  phone?: string;
  address?: string;
  businessName?: string;
  businessDescription?: string;
}

export interface IUserListQuery {
  search?: string;
  role?: UserRole;
  page?: number;
  limit?: number;
}
