import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import { PaymentRecordStatus } from './payment.interface.js';
import * as paymentService from './payment.service.js';

export const createCheckoutSession = asyncHandler(async (req: Request, res: Response) => {
  const requestOrigin =
    typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : undefined;

  const data = await paymentService.createCheckoutSession(
    {
      orderId: req.body.orderId,
      listingId: req.body.listingId,
      shippingAddress: req.body.shippingAddress,
    },
    req.user!.id,
    req.user!.email,
    requestOrigin,
  );
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Stripe checkout session created',
    data,
  });
});

export const verifySession = asyncHandler(async (req: Request, res: Response) => {
  const data = await paymentService.verifyCheckoutSession(
    req.body.sessionId,
    req.user!.id,
    req.user!.role,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Payment verified successfully',
    data,
  });
});

export const webhookHandler = asyncHandler(async (req: Request, res: Response) => {
  const signature = req.headers['stripe-signature'];
  const result = await paymentService.handleStripeWebhook(
    req.body as Buffer,
    typeof signature === 'string' ? signature : undefined,
  );
  res.status(200).json(result);
});

export const getMyPayments = asyncHandler(async (req: Request, res: Response) => {
  const result = await paymentService.getUserPayments(req.user!.id, 'buyerId', {
    status: req.query.status ? (String(req.query.status) as PaymentRecordStatus) : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Payment history retrieved successfully',
    meta: result.meta,
    data: result.payments,
  });
});

export const getMySalesPayments = asyncHandler(async (req: Request, res: Response) => {
  const result = await paymentService.getUserPayments(req.user!.id, 'sellerId', {
    status: req.query.status ? (String(req.query.status) as PaymentRecordStatus) : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller payment history retrieved successfully',
    meta: result.meta,
    data: result.payments,
  });
});

export const getAllPaymentsForAdmin = asyncHandler(async (req: Request, res: Response) => {
  const result = await paymentService.getAllPaymentsForAdmin({
    status: req.query.status ? (String(req.query.status) as PaymentRecordStatus) : undefined,
    search: req.query.search ? String(req.query.search) : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Transactions retrieved successfully',
    meta: result.meta,
    data: result.payments,
  });
});

export const refundPayment = asyncHandler(async (req: Request, res: Response) => {
  const data = await paymentService.refundPayment(String(req.params.id));
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Payment refunded successfully',
    data,
  });
});
