import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendResponse } from '../../utils/sendResponse.js';
import { OrderStatus, PaymentStatus } from './order.interface.js';
import * as orderService from './order.service.js';

export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.createOrder(req.user!.id, req.body);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Order created successfully',
    data,
  });
});

export const getMyOrders = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderService.getBuyerOrders(req.user!.id, {
    status: req.query.status ? (String(req.query.status) as OrderStatus) : undefined,
    paymentStatus: req.query.paymentStatus
      ? (String(req.query.paymentStatus) as PaymentStatus)
      : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Orders retrieved successfully',
    meta: result.meta,
    data: result.orders,
  });
});

export const getMySales = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderService.getSellerOrders(req.user!.id, {
    status: req.query.status ? (String(req.query.status) as OrderStatus) : undefined,
    paymentStatus: req.query.paymentStatus
      ? (String(req.query.paymentStatus) as PaymentStatus)
      : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Sales orders retrieved successfully',
    meta: result.meta,
    data: result.orders,
  });
});

export const getAllOrdersForAdmin = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderService.getAllOrdersForAdmin({
    search: req.query.search ? String(req.query.search) : undefined,
    status: req.query.status ? (String(req.query.status) as OrderStatus) : undefined,
    paymentStatus: req.query.paymentStatus
      ? (String(req.query.paymentStatus) as PaymentStatus)
      : undefined,
    startDate: req.query.startDate ? String(req.query.startDate) : undefined,
    endDate: req.query.endDate ? String(req.query.endDate) : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'All orders retrieved successfully',
    meta: result.meta,
    data: result.orders,
  });
});

export const getOrderById = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.getOrderById(
    String(req.params.id),
    req.user!.id,
    req.user!.role,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Order details retrieved successfully',
    data,
  });
});

export const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.updateOrderStatus(
    String(req.params.id),
    req.body.status,
    req.user!.id,
    req.user!.role,
    req.user!.sellerStatus,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `Order status updated to ${req.body.status}`,
    data,
  });
});
