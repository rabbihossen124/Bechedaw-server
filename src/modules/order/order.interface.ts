import { ObjectId } from 'mongodb';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentStatus = 'unpaid' | 'paid' | 'failed' | 'refunded';

export interface IOrderDocument {
  _id: ObjectId;
  buyerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shippingAddress: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateOrderPayload {
  listingId: string;
  shippingAddress: string;
}

export interface IOrderListQuery {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  page?: number;
  limit?: number;
}

export interface IAdminOrderQuery extends IOrderListQuery {
  search?: string;
  startDate?: string;
  endDate?: string;
}
