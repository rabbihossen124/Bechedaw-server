import { ObjectId } from 'mongodb';

export interface IReviewDocument {
  _id: ObjectId;
  orderId: ObjectId;
  reviewerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
}

export interface ICreateReviewPayload {
  orderId: string;
  rating: number;
  comment: string;
}

export interface IAdminReviewQuery {
  rating?: number;
  search?: string;
  page?: number;
  limit?: number;
}
