import { collections, getDb } from '../../config/db.js';
import { toObjectId } from '../user/user.service.js';

export async function getUserAnalytics(userId: string) {
  const db = getDb();
  const userObjectId = toObjectId(userId, 'user ID');

  const [orderSummaryAgg, userWishlistAgg, recentOrders, recentReviews, monthlySpendingTrends] =
    await Promise.all([
      db
        .collection(collections.orders)
        .aggregate([
          { $match: { buyerId: userObjectId } },
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalAmountSpent: {
                $sum: {
                  $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0],
                },
              },
              deliveredOrders: {
                $sum: {
                  $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0],
                },
              },
            },
          },
          { $project: { _id: 0, totalOrders: 1, totalAmountSpent: 1, deliveredOrders: 1 } },
        ])
        .toArray(),
      db
        .collection(collections.users)
        .aggregate([
          { $match: { _id: userObjectId } },
          {
            $project: {
              _id: 0,
              wishlistCount: { $size: { $ifNull: ['$wishlist', []] } },
            },
          },
        ])
        .toArray(),
      db
        .collection(collections.orders)
        .aggregate([
          { $match: { buyerId: userObjectId } },
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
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
            $project: {
              _id: 1,
              amount: 1,
              status: 1,
              paymentStatus: 1,
              createdAt: 1,
              listing: {
                _id: '$listing._id',
                title: '$listing.title',
                images: '$listing.images',
              },
            },
          },
        ])
        .toArray(),
      db
        .collection(collections.reviews)
        .aggregate([
          { $match: { reviewerId: userObjectId } },
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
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
            $project: {
              _id: 1,
              rating: 1,
              comment: 1,
              createdAt: 1,
              listing: {
                _id: '$listing._id',
                title: '$listing.title',
              },
            },
          },
        ])
        .toArray(),
      db
        .collection(collections.orders)
        .aggregate([
          { $match: { buyerId: userObjectId } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
              orders: { $sum: 1 },
              spent: {
                $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] },
              },
            },
          },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, month: '$_id', orders: 1, spent: 1 } },
        ])
        .toArray(),
    ]);

  const summary = orderSummaryAgg[0] || {
    totalOrders: 0,
    totalAmountSpent: 0,
    deliveredOrders: 0,
  };

  return {
    totalOrders: summary.totalOrders,
    totalAmountSpent: summary.totalAmountSpent,
    deliveredOrders: summary.deliveredOrders,
    wishlistCount: userWishlistAgg[0]?.wishlistCount || 0,
    recentOrders,
    recentReviews,
    monthlySpendingTrends,
  };
}

export async function getSellerAnalytics(sellerId: string) {
  const db = getDb();
  const sellerObjectId = toObjectId(sellerId, 'seller ID');

  const [
    listingStatusAgg,
    orderSummaryAgg,
    monthlyRevenueTrends,
    recentOrders,
    sellerRatingAgg,
  ] = await Promise.all([
    db
      .collection(collections.listings)
      .aggregate([
        { $match: { sellerId: sellerObjectId, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.orders)
      .aggregate([
        { $match: { sellerId: sellerObjectId } },
        {
          $group: {
            _id: null,
            totalOrdersReceived: { $sum: 1 },
            totalSalesRevenue: {
              $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] },
            },
            pendingShipments: {
              $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] },
            },
            deliveredOrders: {
              $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] },
            },
          },
        },
        {
          $project: {
            _id: 0,
            totalOrdersReceived: 1,
            totalSalesRevenue: 1,
            pendingShipments: 1,
            deliveredOrders: 1,
          },
        },
      ])
      .toArray(),
    db
      .collection(collections.orders)
      .aggregate([
        { $match: { sellerId: sellerObjectId } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            orders: { $sum: 1 },
            revenue: {
              $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, month: '$_id', orders: 1, revenue: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.orders)
      .aggregate([
        { $match: { sellerId: sellerObjectId } },
        { $sort: { createdAt: -1 } },
        { $limit: 5 },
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
          $project: {
            _id: 1,
            amount: 1,
            status: 1,
            paymentStatus: 1,
            createdAt: 1,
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
          },
        },
      ])
      .toArray(),
    db
      .collection(collections.reviews)
      .aggregate([
        { $match: { sellerId: sellerObjectId } },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
            reviewCount: { $sum: 1 },
          },
        },
      ])
      .toArray(),
  ]);

  const statusCounts: Record<string, number> = {};
  let totalListings = 0;
  for (const row of listingStatusAgg) {
    statusCounts[row.status] = row.count;
    totalListings += row.count;
  }

  const orderSummary = orderSummaryAgg[0] || {
    totalOrdersReceived: 0,
    totalSalesRevenue: 0,
    pendingShipments: 0,
    deliveredOrders: 0,
  };

  const ratingSummary = sellerRatingAgg[0] || { averageRating: 0, reviewCount: 0 };

  return {
    listings: {
      total: totalListings,
      active: (statusCounts.approved || 0) + (statusCounts.active || 0),
      pending: statusCounts.pending || 0,
      sold: statusCounts.sold || 0,
      rejected: statusCounts.rejected || 0,
    },
    totalOrdersReceived: orderSummary.totalOrdersReceived,
    totalSalesRevenue: orderSummary.totalSalesRevenue,
    pendingShipments: orderSummary.pendingShipments,
    deliveredOrders: orderSummary.deliveredOrders,
    averageRating: Number((ratingSummary.averageRating || 0).toFixed(1)),
    reviewCount: ratingSummary.reviewCount || 0,
    listingStatusDistribution: listingStatusAgg,
    monthlyRevenueTrends,
    recentOrders,
  };
}

export async function getAdminAnalytics() {
  const db = getDb();

  const [
    userRoleAgg,
    sellerStatusAgg,
    listingStatusAgg,
    orderSummaryAgg,
    popularCategories,
    monthlyOrderTrends,
    monthlyListingTrends,
    sellerAppStatusAgg,
    sellerAppApprovalTrends,
    topSellersByRevenue,
  ] = await Promise.all([
    db
      .collection(collections.users)
      .aggregate([
        { $group: { _id: '$role', count: { $sum: 1 } } },
        { $project: { _id: 0, role: '$_id', count: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.users)
      .aggregate([
        { $match: { role: 'seller' } },
        { $group: { _id: '$sellerStatus', count: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.listings)
      .aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.orders)
      .aggregate([
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalRevenue: {
              $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] },
            },
            paidOrders: {
              $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] },
            },
          },
        },
        { $project: { _id: 0, totalOrders: 1, totalRevenue: 1, paidOrders: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.listings)
      .aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: '$categoryId', listingCount: { $sum: 1 } } },
        { $sort: { listingCount: -1 } },
        { $limit: 8 },
        {
          $lookup: {
            from: collections.categories,
            localField: '_id',
            foreignField: '_id',
            as: 'category',
          },
        },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            categoryId: '$_id',
            name: { $ifNull: ['$category.name', 'Uncategorized'] },
            listingCount: 1,
          },
        },
      ])
      .toArray(),
    db
      .collection(collections.orders)
      .aggregate([
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            orders: { $sum: 1 },
            revenue: {
              $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, month: '$_id', orders: 1, revenue: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.listings)
      .aggregate([
        { $match: { isDeleted: { $ne: true } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            listings: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, month: '$_id', listings: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.sellerApplications)
      .aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ])
      .toArray(),
    db
      .collection(collections.sellerApplications)
      .aggregate([
        {
          $group: {
            _id: {
              month: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
              status: '$status',
            },
            count: { $sum: 1 },
          },
        },
        {
          $group: {
            _id: '$_id.month',
            pending: {
              $sum: { $cond: [{ $eq: ['$_id.status', 'pending'] }, '$count', 0] },
            },
            approved: {
              $sum: { $cond: [{ $eq: ['$_id.status', 'approved'] }, '$count', 0] },
            },
            rejected: {
              $sum: { $cond: [{ $eq: ['$_id.status', 'rejected'] }, '$count', 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
        {
          $project: {
            _id: 0,
            month: '$_id',
            pending: 1,
            approved: 1,
            rejected: 1,
          },
        },
      ])
      .toArray(),
    db
      .collection(collections.orders)
      .aggregate([
        { $match: { paymentStatus: 'paid' } },
        {
          $group: {
            _id: '$sellerId',
            totalOrders: { $sum: 1 },
            totalRevenue: { $sum: '$amount' },
          },
        },
        { $sort: { totalRevenue: -1 } },
        { $limit: 10 },
        {
          $lookup: {
            from: collections.users,
            localField: '_id',
            foreignField: '_id',
            as: 'seller',
          },
        },
        { $unwind: { path: '$seller', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            sellerId: '$_id',
            name: '$seller.name',
            businessName: '$seller.businessName',
            totalOrders: 1,
            totalRevenue: 1,
          },
        },
      ])
      .toArray(),
  ]);

  const roleCounts: Record<string, number> = {};
  for (const row of userRoleAgg) {
    roleCounts[row.role] = row.count;
  }

  const sellerCounts: Record<string, number> = {};
  let totalSellers = 0;
  for (const row of sellerStatusAgg) {
    sellerCounts[row.status || 'pending'] = row.count;
    totalSellers += row.count;
  }

  const listingCounts: Record<string, number> = {};
  let totalListings = 0;
  for (const row of listingStatusAgg) {
    listingCounts[row.status] = row.count;
    totalListings += row.count;
  }

  const appCounts: Record<string, number> = {};
  for (const row of sellerAppStatusAgg) {
    appCounts[row.status] = row.count;
  }

  const orderSummary = orderSummaryAgg[0] || {
    totalOrders: 0,
    totalRevenue: 0,
    paidOrders: 0,
  };

  return {
    totalUsers: roleCounts.user || 0,
    sellers: {
      total: totalSellers,
      pending: sellerCounts.pending || 0,
      approved: sellerCounts.approved || 0,
      rejected: sellerCounts.rejected || 0,
    },
    listings: {
      total: totalListings,
      active: (listingCounts.approved || 0) + (listingCounts.active || 0),
      pending: listingCounts.pending || 0,
      sold: listingCounts.sold || 0,
      rejected: listingCounts.rejected || 0,
    },
    totalOrders: orderSummary.totalOrders,
    paidOrders: orderSummary.paidOrders,
    totalRevenue: orderSummary.totalRevenue,
    listingStatusDistribution: listingStatusAgg,
    popularCategories,
    monthlyOrderTrends,
    monthlyListingTrends,
    monthlyRevenueTrends: monthlyOrderTrends.map((row) => ({
      month: row.month,
      revenue: row.revenue,
    })),
    sellerApplications: {
      pending: appCounts.pending || 0,
      approved: appCounts.approved || 0,
      rejected: appCounts.rejected || 0,
      approvalTrends: sellerAppApprovalTrends,
    },
    topSellersByRevenue,
  };
}
