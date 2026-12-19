import { ObjectId } from 'mongodb';
import { collections, getDb } from '../../config/db.js';
import { UserRole } from '../../types/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { IListingDocument } from '../listing/listing.interface.js';
import { toObjectId } from '../user/user.service.js';
import {
  IAdminOrderQuery,
  ICreateOrderPayload,
  IOrderDocument,
  IOrderListQuery,
  OrderStatus,
} from './order.interface.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildOrderLookupStages() {
  return [
    {
      $lookup: {
        from: collections.listings,
        localField: 'listingId',
        foreignField: '_id',
        as: 'listing',
      },
    },
    { $unwind: { path: '$listing', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: collections.users,
        localField: 'buyerId',
        foreignField: '_id',
        as: 'buyer',
      },
    },
    { $unwind: { path: '$buyer', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: collections.users,
        localField: 'sellerId',
        foreignField: '_id',
        as: 'seller',
      },
    },
    { $unwind: { path: '$seller', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: collections.reviews,
        localField: '_id',
        foreignField: 'orderId',
        as: 'review',
      },
    },
    { $unwind: { path: '$review', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        buyerId: 1,
        sellerId: 1,
        listingId: 1,
        amount: 1,
        status: 1,
        paymentStatus: 1,
        shippingAddress: 1,
        createdAt: 1,
        updatedAt: 1,
        listing: {
          _id: '$listing._id',
          title: '$listing.title',
          images: '$listing.images',
          price: '$listing.price',
          condition: '$listing.condition',
          location: '$listing.location',
          status: '$listing.status',
        },
        buyer: {
          _id: '$buyer._id',
          name: '$buyer.name',
          email: '$buyer.email',
          profileImage: '$buyer.profileImage',
          phone: '$buyer.phone',
        },
        seller: {
          _id: '$seller._id',
          name: '$seller.name',
          email: '$seller.email',
          businessName: '$seller.businessName',
          profileImage: '$seller.profileImage',
          phone: '$seller.phone',
        },
        hasReview: { $cond: [{ $ifNull: ['$review._id', false] }, true, false] },
      },
    },
  ];
}

export async function createOrder(buyerId: string, payload: ICreateOrderPayload) {
  const db = getDb();
  const buyerObjectId = toObjectId(buyerId, 'buyer ID');
  const listingObjectId = toObjectId(payload.listingId, 'listing ID');

  const listing = await db.collection<IListingDocument>(collections.listings).findOne({
    _id: listingObjectId,
    isDeleted: { $ne: true },
  });

  if (!listing) {
    throw new ApiError(404, 'Listing not found');
  }

  if (listing.status !== 'approved' && listing.status !== 'active') {
    throw new ApiError(400, 'This listing is not available for purchase');
  }

  if (listing.sellerId.toString() === buyerId) {
    throw new ApiError(400, 'You cannot purchase your own listing');
  }

  const ordersCol = db.collection<IOrderDocument>(collections.orders);

  const alreadyPurchased = await ordersCol.findOne({
    listingId: listingObjectId,
    $or: [
      { paymentStatus: 'paid' },
      { status: { $in: ['confirmed', 'shipped', 'delivered'] } },
    ],
  });

  if (alreadyPurchased) {
    throw new ApiError(409, 'This listing has already been purchased');
  }

  const existingPendingOrder = await ordersCol.findOne({
    buyerId: buyerObjectId,
    listingId: listingObjectId,
    status: 'pending',
    paymentStatus: { $in: ['unpaid', 'failed'] },
  });

  const now = new Date();

  if (existingPendingOrder) {
    const updated = await ordersCol.findOneAndUpdate(
      { _id: existingPendingOrder._id },
      {
        $set: {
          amount: listing.price,
          shippingAddress: payload.shippingAddress,
          updatedAt: now,
        },
      },
      { returnDocument: 'after' },
    );
    return updated;
  }

  const newOrder: Omit<IOrderDocument, '_id'> = {
    buyerId: buyerObjectId,
    sellerId: listing.sellerId,
    listingId: listingObjectId,
    amount: listing.price,
    status: 'pending',
    paymentStatus: 'unpaid',
    shippingAddress: payload.shippingAddress,
    createdAt: now,
    updatedAt: now,
  };

  const result = await ordersCol.insertOne(newOrder as IOrderDocument);
  return {
    _id: result.insertedId,
    ...newOrder,
  };
}

export async function getBuyerOrders(buyerId: string, query: IOrderListQuery) {
  const db = getDb();
  const buyerObjectId = toObjectId(buyerId, 'buyer ID');
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = { buyerId: buyerObjectId };
  if (query.status) match.status = query.status;
  if (query.paymentStatus) match.paymentStatus = query.paymentStatus;

  const col = db.collection<IOrderDocument>(collections.orders);
  const [orders, total] = await Promise.all([
    col
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...buildOrderLookupStages(),
      ])
      .toArray(),
    col.countDocuments(match),
  ]);

  return {
    orders,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getSellerOrders(sellerId: string, query: IOrderListQuery) {
  const db = getDb();
  const sellerObjectId = toObjectId(sellerId, 'seller ID');
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = { sellerId: sellerObjectId };
  if (query.status) match.status = query.status;
  if (query.paymentStatus) match.paymentStatus = query.paymentStatus;

  const col = db.collection<IOrderDocument>(collections.orders);
  const [orders, total] = await Promise.all([
    col
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...buildOrderLookupStages(),
      ])
      .toArray(),
    col.countDocuments(match),
  ]);

  return {
    orders,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getAllOrdersForAdmin(query: IAdminOrderQuery) {
  const db = getDb();
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = {};
  if (query.status) match.status = query.status;
  if (query.paymentStatus) match.paymentStatus = query.paymentStatus;

  if (query.startDate || query.endDate) {
    const dateFilter: Record<string, Date> = {};
    if (query.startDate) {
      const start = new Date(query.startDate);
      if (!Number.isNaN(start.getTime())) dateFilter.$gte = start;
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      if (!Number.isNaN(end.getTime())) dateFilter.$lte = end;
    }
    if (Object.keys(dateFilter).length > 0) {
      match.createdAt = dateFilter;
    }
  }

  const col = db.collection<IOrderDocument>(collections.orders);

  const searchTerm = query.search?.trim();
  const pipeline: Record<string, unknown>[] = [
    { $match: match },
    ...buildOrderLookupStages(),
  ];

  if (searchTerm) {
    const regex = new RegExp(escapeRegex(searchTerm), 'i');
    const searchOr: Record<string, unknown>[] = [
      { 'buyer.name': regex },
      { 'buyer.email': regex },
      { 'seller.name': regex },
      { 'seller.email': regex },
      { 'listing.title': regex },
    ];
    if (ObjectId.isValid(searchTerm)) {
      searchOr.push({ _id: new ObjectId(searchTerm) });
    }
    pipeline.push({ $match: { $or: searchOr } });
  }

  const [facetResult] = await col
    .aggregate([
      ...pipeline,
      { $sort: { createdAt: -1 } },
      {
        $facet: {
          orders: [{ $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: 'count' }],
        },
      },
    ])
    .toArray();

  const orders = facetResult?.orders || [];
  const total = facetResult?.totalCount?.[0]?.count || 0;

  return {
    orders,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getOrderById(orderId: string, requesterId: string, requesterRole: UserRole) {
  const db = getDb();
  const orderObjectId = toObjectId(orderId, 'order ID');

  const [order] = await db
    .collection<IOrderDocument>(collections.orders)
    .aggregate([
      { $match: { _id: orderObjectId } },
      ...buildOrderLookupStages(),
    ])
    .toArray();

  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  const isAdmin = requesterRole === 'admin';
  const isBuyer = order.buyerId.toString() === requesterId;
  const isSeller = order.sellerId.toString() === requesterId;

  if (!isAdmin && !isBuyer && !isSeller) {
    throw new ApiError(403, 'You do not have permission to view this order');
  }

  const payment = await db.collection(collections.payments).findOne({ orderId: orderObjectId });

  return {
    ...order,
    payment,
  };
}

export async function updateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
  requesterId: string,
  requesterRole: UserRole,
  sellerStatus?: string,
) {
  const db = getDb();
  const orderObjectId = toObjectId(orderId, 'order ID');
  const col = db.collection<IOrderDocument>(collections.orders);

  const existing = await col.findOne({ _id: orderObjectId });
  if (!existing) {
    throw new ApiError(404, 'Order not found');
  }

  const isAdmin = requesterRole === 'admin';
  const isBuyer = existing.buyerId.toString() === requesterId;
  const isApprovedSellerOwner =
    requesterRole === 'seller' &&
    sellerStatus === 'approved' &&
    existing.sellerId.toString() === requesterId;

  if (!isAdmin && !isBuyer && !isApprovedSellerOwner) {
    throw new ApiError(403, 'You do not have permission to update this order');
  }

  if (existing.status === 'cancelled' || existing.status === 'refunded') {
    throw new ApiError(400, `Cannot update an order that is already ${existing.status}`);
  }

  const updates: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: new Date(),
  };

  if (isAdmin) {
    if (nextStatus === 'refunded' && existing.paymentStatus === 'paid') {
      updates.paymentStatus = 'refunded';
    }
  } else if (isBuyer) {
    if (nextStatus === 'cancelled') {
      if (existing.status !== 'pending' || existing.paymentStatus === 'paid') {
        throw new ApiError(400, 'Only unpaid pending orders can be cancelled');
      }
    } else if (nextStatus === 'delivered') {
      if (existing.status !== 'shipped') {
        throw new ApiError(400, 'Order can only be marked delivered after it is shipped');
      }
    } else {
      throw new ApiError(403, 'Buyers can only cancel pending orders or mark shipped orders delivered');
    }
  } else if (isApprovedSellerOwner) {
    if (nextStatus === 'shipped') {
      if (existing.status !== 'confirmed') {
        throw new ApiError(400, 'Only confirmed orders can be marked as shipped');
      }
    } else if (nextStatus === 'delivered') {
      if (existing.status !== 'shipped') {
        throw new ApiError(400, 'Order can only be marked delivered after it is shipped');
      }
    } else {
      throw new ApiError(403, 'Sellers can only mark confirmed orders shipped or shipped orders delivered');
    }
  }

  const updated = await col.findOneAndUpdate(
    { _id: orderObjectId },
    { $set: updates },
    { returnDocument: 'after' },
  );

  if (isAdmin && nextStatus === 'refunded') {
    await db
      .collection(collections.payments)
      .updateMany({ orderId: orderObjectId, status: 'paid' }, { $set: { status: 'refunded' } });
  }

  return updated;
}
