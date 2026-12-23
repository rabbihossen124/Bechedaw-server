import { ObjectId } from 'mongodb';
import Stripe from 'stripe';
import { collections, getDb } from '../../config/db.js';
import { env } from '../../config/env.js';
import { UserRole } from '../../types/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { IListingDocument } from '../listing/listing.interface.js';
import { IOrderDocument } from '../order/order.interface.js';
import { toObjectId } from '../user/user.service.js';
import { IPaymentDocument, IPaymentQuery } from './payment.interface.js';

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  if (!env.stripeSecretKey) {
    throw new ApiError(500, 'Stripe secret key is not configured on the server');
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.stripeSecretKey);
  }
  return stripeClient;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPaymentLookupStages() {
  return [
    {
      $lookup: {
        from: collections.orders,
        localField: 'orderId',
        foreignField: '_id',
        as: 'order',
      },
    },
    { $unwind: { path: '$order', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: collections.listings,
        localField: 'order.listingId',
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
      $project: {
        _id: 1,
        orderId: 1,
        transactionId: 1,
        amount: 1,
        currency: 1,
        method: 1,
        status: 1,
        createdAt: 1,
        updatedAt: 1,
        orderStatus: '$order.status',
        listing: {
          _id: '$listing._id',
          title: '$listing.title',
          images: '$listing.images',
        },
        buyer: {
          _id: '$buyer._id',
          name: '$buyer.name',
          email: '$buyer.email',
        },
        seller: {
          _id: '$seller._id',
          name: '$seller.name',
          email: '$seller.email',
          businessName: '$seller.businessName',
        },
      },
    },
  ];
}

async function finalizePaidOrder(
  orderObjectId: ObjectId,
  session: Stripe.Checkout.Session,
): Promise<IPaymentDocument> {
  const db = getDb();
  const ordersCol = db.collection<IOrderDocument>(collections.orders);
  const paymentsCol = db.collection<IPaymentDocument>(collections.payments);
  const listingsCol = db.collection<IListingDocument>(collections.listings);

  const order = await ordersCol.findOne({ _id: orderObjectId });
  if (!order) {
    throw new ApiError(404, 'Related order not found');
  }

  const existingPaidPayment = await paymentsCol.findOne({
    orderId: orderObjectId,
    status: 'paid',
  });

  if (existingPaidPayment) {
    return existingPaidPayment;
  }

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  const transactionId = paymentIntentId || session.id;
  const now = new Date();

  const gatewayResponse = {
    sessionId: session.id,
    paymentIntentId: paymentIntentId || null,
    paymentStatus: session.payment_status,
    customerEmail: session.customer_details?.email || null,
    amountTotal: session.amount_total,
    currency: session.currency,
  };

  const existingPending = await paymentsCol.findOne({
    $or: [{ stripeSessionId: session.id }, { orderId: orderObjectId, status: 'pending' }],
  });

  let savedPayment: IPaymentDocument;

  if (existingPending) {
    const updated = await paymentsCol.findOneAndUpdate(
      { _id: existingPending._id },
      {
        $set: {
          transactionId,
          stripeSessionId: session.id,
          stripePaymentIntentId: paymentIntentId,
          amount: order.amount,
          status: 'paid',
          gatewayResponse,
          updatedAt: now,
        },
      },
      { returnDocument: 'after' },
    );
    savedPayment = updated!;
  } else {
    const newPayment: Omit<IPaymentDocument, '_id'> = {
      orderId: orderObjectId,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      transactionId,
      stripeSessionId: session.id,
      stripePaymentIntentId: paymentIntentId,
      amount: order.amount,
      currency: (session.currency || 'bdt').toUpperCase(),
      method: 'stripe',
      status: 'paid',
      gatewayResponse,
      createdAt: now,
      updatedAt: now,
    };
    const insertResult = await paymentsCol.insertOne(newPayment as IPaymentDocument);
    savedPayment = { _id: insertResult.insertedId, ...newPayment };
  }

  await ordersCol.updateOne(
    { _id: orderObjectId },
    {
      $set: {
        paymentStatus: 'paid',
        status: order.status === 'pending' ? 'confirmed' : order.status,
        updatedAt: now,
      },
    },
  );

  const listingDoc = await listingsCol.findOne({ _id: order.listingId });
  const nextStock = Math.max(0, (typeof listingDoc?.stock === 'number' ? listingDoc.stock : 1) - 1);

  await listingsCol.updateOne(
    { _id: order.listingId },
    {
      $set: {
        stock: nextStock,
        ...(nextStock <= 0 ? { status: 'sold', isFeatured: false } : {}),
        updatedAt: now,
      },
    },
  );

  return savedPayment;
}

async function finalizeDeferredListingOrder(
  session: Stripe.Checkout.Session,
): Promise<{ payment: IPaymentDocument; order: IOrderDocument }> {
  const db = getDb();
  const ordersCol = db.collection<IOrderDocument>(collections.orders);
  const paymentsCol = db.collection<IPaymentDocument>(collections.payments);
  const listingsCol = db.collection<IListingDocument>(collections.listings);

  const existingPaidPayment = await paymentsCol.findOne({
    stripeSessionId: session.id,
    status: 'paid',
  });

  if (existingPaidPayment) {
    const existingOrder = await ordersCol.findOne({ _id: existingPaidPayment.orderId });
    if (existingOrder) {
      return { payment: existingPaidPayment, order: existingOrder };
    }
  }

  const listingId = session.metadata?.listingId;
  const buyerId = session.metadata?.buyerId;
  const shippingAddress = session.metadata?.shippingAddress?.trim() || 'Provided at checkout';

  if (!listingId || !ObjectId.isValid(listingId) || !buyerId || !ObjectId.isValid(buyerId)) {
    throw new ApiError(400, 'Invalid checkout metadata in payment session');
  }

  const listingObjectId = new ObjectId(listingId);
  const buyerObjectId = new ObjectId(buyerId);
  const listing = await listingsCol.findOne({
    _id: listingObjectId,
    isDeleted: { $ne: true },
  });

  if (!listing) {
    throw new ApiError(404, 'Listing associated with this payment was not found');
  }

  const now = new Date();
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  const transactionId = paymentIntentId || session.id;

  const newOrderData: Omit<IOrderDocument, '_id'> = {
    buyerId: buyerObjectId,
    sellerId: listing.sellerId,
    listingId: listingObjectId,
    amount: listing.price,
    status: 'confirmed',
    paymentStatus: 'paid',
    shippingAddress,
    createdAt: now,
    updatedAt: now,
  };

  const orderInsert = await ordersCol.insertOne(newOrderData as IOrderDocument);
  const savedOrder: IOrderDocument = { _id: orderInsert.insertedId, ...newOrderData };

  const gatewayResponse = {
    sessionId: session.id,
    paymentIntentId: paymentIntentId || null,
    paymentStatus: session.payment_status,
    customerEmail: session.customer_details?.email || null,
    amountTotal: session.amount_total,
    currency: session.currency,
  };

  const newPaymentData: Omit<IPaymentDocument, '_id'> = {
    orderId: savedOrder._id,
    buyerId: buyerObjectId,
    sellerId: listing.sellerId,
    transactionId,
    stripeSessionId: session.id,
    stripePaymentIntentId: paymentIntentId,
    amount: listing.price,
    currency: (session.currency || 'bdt').toUpperCase(),
    method: 'stripe',
    status: 'paid',
    gatewayResponse,
    createdAt: now,
    updatedAt: now,
  };

  const paymentInsert = await paymentsCol.insertOne(newPaymentData as IPaymentDocument);
  const savedPayment: IPaymentDocument = { _id: paymentInsert.insertedId, ...newPaymentData };

  const nextStock = Math.max(0, (typeof listing.stock === 'number' ? listing.stock : 1) - 1);

  await listingsCol.updateOne(
    { _id: listingObjectId },
    {
      $set: {
        stock: nextStock,
        ...(nextStock <= 0 ? { status: 'sold', isFeatured: false } : {}),
        updatedAt: now,
      },
    },
  );

  return { payment: savedPayment, order: savedOrder };
}

function resolveClientBaseUrl(requestOrigin?: string): string {
  if (requestOrigin && env.clientUrls.includes(requestOrigin)) {
    return requestOrigin;
  }
  if (env.betterAuthUrl && !env.betterAuthUrl.includes('localhost')) {
    return env.betterAuthUrl;
  }
  const prodOrigin = env.clientUrls.find((url) => !url.includes('localhost'));
  return prodOrigin || env.clientUrls[0] || 'http://localhost:3000';
}

export async function createCheckoutSession(
  input: { orderId?: string; listingId?: string; shippingAddress?: string },
  buyerId: string,
  buyerEmail: string,
  requestOrigin?: string,
) {
  const db = getDb();
  const stripe = getStripe();
  const clientBaseUrl = resolveClientBaseUrl(requestOrigin);

  if (input.listingId && !input.orderId) {
    const listingObjectId = toObjectId(input.listingId, 'listing ID');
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

    const currentStock = typeof listing.stock === 'number' ? listing.stock : 1;
    if (currentStock <= 0) {
      throw new ApiError(409, 'This listing is currently out of stock');
    }

    const unitAmount = Math.round(listing.price * 100);
    if (unitAmount <= 0) {
      throw new ApiError(400, 'Invalid listing price for payment');
    }

    const shippingAddress = input.shippingAddress?.trim() || '';
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: buyerEmail || undefined,
      line_items: [
        {
          price_data: {
            currency: 'bdt',
            unit_amount: unitAmount,
            product_data: {
              name: listing.title,
              description: `Direct purchase on Bechedaw.com`,
              images: listing.images?.length ? [listing.images[0]] : undefined,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        listingId: listing._id.toString(),
        buyerId,
        sellerId: listing.sellerId.toString(),
        shippingAddress: shippingAddress.slice(0, 300),
      },
      success_url: `${clientBaseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientBaseUrl}/payment/cancel?listingId=${listing._id.toString()}`,
    });

    return {
      sessionId: session.id,
      url: session.url,
    };
  }

  if (!input.orderId) {
    throw new ApiError(400, 'Order ID or listing details are required');
  }

  const orderObjectId = toObjectId(input.orderId, 'order ID');

  const order = await db.collection<IOrderDocument>(collections.orders).findOne({
    _id: orderObjectId,
  });

  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  if (order.buyerId.toString() !== buyerId) {
    throw new ApiError(403, 'You can only pay for your own orders');
  }

  if (order.status === 'cancelled' || order.status === 'refunded') {
    throw new ApiError(400, `Cannot initiate payment for a ${order.status} order`);
  }

  if (order.paymentStatus === 'paid') {
    throw new ApiError(409, 'This order has already been paid');
  }

  const existingPaidPayment = await db.collection<IPaymentDocument>(collections.payments).findOne({
    orderId: orderObjectId,
    status: 'paid',
  });

  if (existingPaidPayment) {
    throw new ApiError(409, 'A successful payment already exists for this order');
  }

  const listing = await db.collection<IListingDocument>(collections.listings).findOne({
    _id: order.listingId,
  });

  if (!listing) {
    throw new ApiError(404, 'Listing associated with this order was not found');
  }

  const unitAmount = Math.round(order.amount * 100);

  if (unitAmount <= 0) {
    throw new ApiError(400, 'Invalid order amount for payment');
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    customer_email: buyerEmail || undefined,
    line_items: [
      {
        price_data: {
          currency: 'bdt',
          unit_amount: unitAmount,
          product_data: {
            name: listing.title,
            description: `Order #${order._id.toString()}`,
            images: listing.images?.length ? [listing.images[0]] : undefined,
          },
        },
        quantity: 1,
      },
    ],
    metadata: {
      orderId: order._id.toString(),
      buyerId,
      listingId: order.listingId.toString(),
    },
    success_url: `${clientBaseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&order_id=${order._id.toString()}`,
    cancel_url: `${clientBaseUrl}/payment/cancel?order_id=${order._id.toString()}`,
  });

  const now = new Date();
  const paymentsCol = db.collection<IPaymentDocument>(collections.payments);
  const paymentDoc: Omit<IPaymentDocument, '_id'> = {
    orderId: orderObjectId,
    buyerId: order.buyerId,
    sellerId: order.sellerId,
    transactionId: session.id,
    stripeSessionId: session.id,
    amount: order.amount,
    currency: 'BDT',
    method: 'stripe',
    status: 'pending',
    gatewayResponse: { sessionId: session.id },
    createdAt: now,
    updatedAt: now,
  };

  const result = await paymentsCol.insertOne(paymentDoc as IPaymentDocument);

  return {
    paymentId: result.insertedId,
    sessionId: session.id,
    url: session.url,
  };
}

export async function verifyCheckoutSession(
  sessionId: string,
  requesterId: string,
  requesterRole: UserRole,
) {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  const orderId = session.metadata?.orderId;
  if (!orderId) {
    const metadataBuyerId = session.metadata?.buyerId;
    if (requesterRole !== 'admin' && metadataBuyerId !== requesterId) {
      throw new ApiError(403, 'You do not have permission to verify this payment');
    }

    if (session.payment_status !== 'paid') {
      throw new ApiError(400, `Payment not completed (status: ${session.payment_status})`);
    }

    return finalizeDeferredListingOrder(session);
  }

  if (!ObjectId.isValid(orderId)) {
    throw new ApiError(400, 'Invalid order metadata in payment session');
  }

  const orderObjectId = new ObjectId(orderId);
  const db = getDb();
  const order = await db.collection<IOrderDocument>(collections.orders).findOne({
    _id: orderObjectId,
  });

  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  if (requesterRole !== 'admin' && order.buyerId.toString() !== requesterId) {
    throw new ApiError(403, 'You do not have permission to verify this payment');
  }

  if (session.payment_status !== 'paid') {
    await db.collection<IPaymentDocument>(collections.payments).updateOne(
      { stripeSessionId: session.id, status: 'pending' },
      { $set: { status: 'failed', updatedAt: new Date() } },
    );
    await db.collection<IOrderDocument>(collections.orders).updateOne(
      { _id: orderObjectId, paymentStatus: { $ne: 'paid' } },
      { $set: { paymentStatus: 'failed', updatedAt: new Date() } },
    );
    throw new ApiError(400, `Payment not completed (status: ${session.payment_status})`);
  }

  const payment = await finalizePaidOrder(orderObjectId, session);
  const updatedOrder = await db
    .collection<IOrderDocument>(collections.orders)
    .findOne({ _id: orderObjectId });

  return {
    payment,
    order: updatedOrder,
  };
}

export async function handleStripeWebhook(rawBody: Buffer, signature: string | undefined) {
  const stripe = getStripe();

  if (!env.stripeWebhookSecret) {
    throw new ApiError(500, 'Stripe webhook secret is not configured');
  }
  if (!signature) {
    throw new ApiError(400, 'Missing Stripe signature header');
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, env.stripeWebhookSecret);
  } catch {
    throw new ApiError(400, 'Invalid Stripe webhook signature');
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;
    if (session.payment_status === 'paid') {
      if (orderId && ObjectId.isValid(orderId)) {
        await finalizePaidOrder(new ObjectId(orderId), session);
      } else if (session.metadata?.listingId) {
        await finalizeDeferredListingOrder(session);
      }
    }
  } else if (event.type === 'checkout.session.expired') {
    const session = event.data.object as Stripe.Checkout.Session;
    const db = getDb();
    await db.collection<IPaymentDocument>(collections.payments).updateOne(
      { stripeSessionId: session.id, status: 'pending' },
      { $set: { status: 'failed', updatedAt: new Date() } },
    );
  }

  return { received: true };
}

export async function getUserPayments(userId: string, field: 'buyerId' | 'sellerId', query: IPaymentQuery) {
  const db = getDb();
  const userObjectId = toObjectId(userId, 'user ID');
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = { [field]: userObjectId };
  if (query.status) {
    match.status = query.status;
  }

  const col = db.collection<IPaymentDocument>(collections.payments);
  const [payments, total] = await Promise.all([
    col
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        ...buildPaymentLookupStages(),
      ])
      .toArray(),
    col.countDocuments(match),
  ]);

  return {
    payments,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getAllPaymentsForAdmin(query: IPaymentQuery) {
  const db = getDb();
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = {};
  if (query.status) {
    match.status = query.status;
  }

  const col = db.collection<IPaymentDocument>(collections.payments);
  const pipeline: Record<string, unknown>[] = [
    { $match: match },
    ...buildPaymentLookupStages(),
  ];

  const searchTerm = query.search?.trim();
  if (searchTerm) {
    const regex = new RegExp(escapeRegex(searchTerm), 'i');
    const searchOr: Record<string, unknown>[] = [
      { transactionId: regex },
      { 'buyer.name': regex },
      { 'buyer.email': regex },
      { 'seller.name': regex },
      { 'seller.email': regex },
    ];
    if (ObjectId.isValid(searchTerm)) {
      searchOr.push({ orderId: new ObjectId(searchTerm) });
    }
    pipeline.push({ $match: { $or: searchOr } });
  }

  const [facetResult] = await col
    .aggregate([
      ...pipeline,
      { $sort: { createdAt: -1 } },
      {
        $facet: {
          payments: [{ $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: 'count' }],
        },
      },
    ])
    .toArray();

  const payments = facetResult?.payments || [];
  const total = facetResult?.totalCount?.[0]?.count || 0;

  return {
    payments,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function refundPayment(paymentId: string) {
  const db = getDb();
  const paymentObjectId = toObjectId(paymentId, 'payment ID');
  const paymentsCol = db.collection<IPaymentDocument>(collections.payments);

  const payment = await paymentsCol.findOne({ _id: paymentObjectId });
  if (!payment) {
    throw new ApiError(404, 'Payment record not found');
  }

  if (payment.status !== 'paid') {
    throw new ApiError(400, `Only paid transactions can be refunded (current: ${payment.status})`);
  }

  if (payment.stripePaymentIntentId && env.stripeSecretKey) {
    const stripe = getStripe();
    await stripe.refunds.create({
      payment_intent: payment.stripePaymentIntentId,
    });
  }

  const now = new Date();
  const updatedPayment = await paymentsCol.findOneAndUpdate(
    { _id: paymentObjectId },
    { $set: { status: 'refunded', updatedAt: now } },
    { returnDocument: 'after' },
  );

  await db.collection<IOrderDocument>(collections.orders).updateOne(
    { _id: payment.orderId },
    { $set: { status: 'refunded', paymentStatus: 'refunded', updatedAt: now } },
  );

  return updatedPayment;
}
