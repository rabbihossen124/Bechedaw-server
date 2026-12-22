import { ObjectId } from 'mongodb';
import { SellerStatus } from '../../types/index.js';

export interface ISellerApplicationDocument {
  _id: ObjectId;
  userId: ObjectId;
  businessName: string;
  businessDescription: string;
  nidOrDocument?: string;
  status: SellerStatus;
  reviewedBy?: ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
}

export interface ISubmitSellerAppPayload {
  businessName: string;
  businessDescription: string;
  nidOrDocument?: string;
}

export interface IReviewSellerAppPayload {
  status: 'approved' | 'rejected';
}

export interface ISellerApplicationQuery {
  status?: SellerStatus;
  page?: number;
  limit?: number;
}

export interface ISellerListQuery {
  sellerStatus?: SellerStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export interface IUpdateSellerStatusPayload {
  sellerStatus?: SellerStatus;
  isBanned?: boolean;
}
