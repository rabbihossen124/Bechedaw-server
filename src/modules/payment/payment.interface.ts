import { ObjectId } from 'mongodb';

export type PaymentRecordStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface IPaymentDocument {
  _id: ObjectId;
  orderId: ObjectId;
  buyerId: ObjectId;
  sellerId: ObjectId;
  transactionId: string;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  amount: number;
  currency: string;
  method: string;
  status: PaymentRecordStatus;
  gatewayResponse?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPaymentQuery {
  status?: PaymentRecordStatus;
  search?: string;
  page?: number;
  limit?: number;
}
