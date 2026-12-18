import { collections, getDb } from '../../config/db.js';
import { UserRole } from '../../types/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { IUserDocument } from '../user/user.interface.js';
import { toObjectId } from '../user/user.service.js';
import {
  IReviewSellerAppPayload,
  ISellerApplicationDocument,
  ISellerApplicationQuery,
  ISubmitSellerAppPayload,
} from './sellerApplication.interface.js';

export async function submitSellerApplication(
  userId: string,
  role: UserRole,
  payload: ISubmitSellerAppPayload,
) {
  if (role === 'admin') {
    throw new ApiError(400, 'Admin accounts cannot apply as sellers');
  }

  const db = getDb();
  const userObjectId = toObjectId(userId, 'user ID');

  const user = await db.collection<IUserDocument>(collections.users).findOne({ _id: userObjectId });
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  if (user.role === 'seller' && user.sellerStatus === 'approved') {
    throw new ApiError(400, 'Your account is already an approved seller');
  }

  const applicationsCol = db.collection<ISellerApplicationDocument>(collections.sellerApplications);
  const existingPending = await applicationsCol.findOne({
    userId: userObjectId,
    status: 'pending',
  });

  if (existingPending) {
    throw new ApiError(409, 'You already have a pending seller application');
  }

  const newApplication: Omit<ISellerApplicationDocument, '_id'> = {
    userId: userObjectId,
    businessName: payload.businessName,
    businessDescription: payload.businessDescription,
    nidOrDocument: payload.nidOrDocument,
    status: 'pending',
    createdAt: new Date(),
  };

  const result = await applicationsCol.insertOne(newApplication as ISellerApplicationDocument);

  await db.collection<IUserDocument>(collections.users).updateOne(
    { _id: userObjectId },
    {
      $set: {
        businessName: payload.businessName,
        businessDescription: payload.businessDescription,
        ...(user.role === 'seller' ? { sellerStatus: 'pending' } : {}),
        updatedAt: new Date(),
      },
    },
  );

  return {
    _id: result.insertedId,
    ...newApplication,
  };
}

export async function getMySellerApplication(userId: string) {
  const db = getDb();
  const userObjectId = toObjectId(userId, 'user ID');

  const [user, application] = await Promise.all([
    db.collection<IUserDocument>(collections.users).findOne({ _id: userObjectId }),
    db
      .collection<ISellerApplicationDocument>(collections.sellerApplications)
      .find({ userId: userObjectId })
      .sort({ createdAt: -1 })
      .limit(1)
      .next(),
  ]);

  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  return {
    role: user.role,
    sellerStatus: user.sellerStatus,
    application,
  };
}

export async function getAllSellerApplications(query: ISellerApplicationQuery) {
  const db = getDb();
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const match: Record<string, unknown> = {};
  if (query.status) {
    match.status = query.status;
  }

  const col = db.collection<ISellerApplicationDocument>(collections.sellerApplications);

  const [applications, total] = await Promise.all([
    col
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: collections.users,
            localField: 'userId',
            foreignField: '_id',
            as: 'applicant',
          },
        },
        { $unwind: { path: '$applicant', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            userId: 1,
            businessName: 1,
            businessDescription: 1,
            nidOrDocument: 1,
            status: 1,
            reviewedBy: 1,
            reviewedAt: 1,
            createdAt: 1,
            applicant: {
              _id: '$applicant._id',
              name: '$applicant.name',
              email: '$applicant.email',
              profileImage: '$applicant.profileImage',
              role: '$applicant.role',
              sellerStatus: '$applicant.sellerStatus',
            },
          },
        },
      ])
      .toArray(),
    col.countDocuments(match),
  ]);

  return {
    applications,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function reviewSellerApplication(
  applicationId: string,
  adminId: string,
  payload: IReviewSellerAppPayload,
) {
  const db = getDb();
  const appObjectId = toObjectId(applicationId, 'application ID');
  const adminObjectId = toObjectId(adminId, 'admin ID');

  const applicationsCol = db.collection<ISellerApplicationDocument>(collections.sellerApplications);
  const application = await applicationsCol.findOne({ _id: appObjectId });

  if (!application) {
    throw new ApiError(404, 'Seller application not found');
  }

  if (application.status !== 'pending') {
    throw new ApiError(400, `Application has already been ${application.status}`);
  }

  const reviewedAt = new Date();
  const updatedApplication = await applicationsCol.findOneAndUpdate(
    { _id: appObjectId },
    {
      $set: {
        status: payload.status,
        reviewedBy: adminObjectId,
        reviewedAt,
      },
    },
    { returnDocument: 'after' },
  );

  const applicant = await db
    .collection<IUserDocument>(collections.users)
    .findOne({ _id: application.userId });

  if (applicant) {
    await db.collection<IUserDocument>(collections.users).updateOne(
      { _id: application.userId },
      {
        $set:
          payload.status === 'approved'
            ? {
                role: 'seller',
                sellerStatus: 'approved',
                businessName: application.businessName,
                businessDescription: application.businessDescription,
                updatedAt: reviewedAt,
              }
            : {
                sellerStatus: 'rejected',
                updatedAt: reviewedAt,
              },
      },
    );
  }

  return updatedApplication;
}
